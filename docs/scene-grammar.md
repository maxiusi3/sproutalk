# 场景语法规格（Scene Grammar Specification）

本文件定义《话芽镇》（Sproutalk）第一版语言理解引擎的完整规格，对应 [ADR-0003](./adr/0003-understand-meaning-not-match-target.md) 与 [ADR-0004](./adr/0004-rule-based-scene-grammar-before-llm.md)。术语严格遵循 [`GLOSSARY.md`](../GLOSSARY.md)。

> 本文只定义规格、规则、语料与 TypeScript 类型草案，不包含运行时实现代码（实现归 `.scratch/language-engine/`）。

---

## 一、目标与非目标

### 目标
1. **规则式、确定、可测试**：给定同一份 `SceneGrammar`、`Lexicon` 与输入候选，每次运行必须得到完全一致的 `Understanding` 结果，方便用 Vitest 跑语料回归测试。
2. **离线与零延迟**：全部计算在设备本地毫秒级完成，不依赖云端大模型。
3. **意思优先、语法宽容**：对 6–10 岁玩家允许冠词缺失、单复数不匹配、中式语序（如 `"cat red"` `"apple three"`）以及短语级表达（如 `"red hat"`），只要核心词槽清楚就判为**听懂**，再由居民用完整句**复述**。
4. **场景敏感**：利用当前委托期望的意图列表和候选物品集合做先验消歧，显著降低儿童语音识别同音错字造成的误解。

### 非目标
- **不做开放域闲聊**：不理解脱离当前委托语境的自由聊天（如 `"What is your favorite movie?"`），这类输入统一判为 `out_of_scope`（没听懂）并触发提示阶梯。
- **不做发音质量打分**：本层只判断"说了什么意思"，不评价音素标准度（发音评分留在阶段 6）。
- **不做复杂深层句法树分析**：第一版对话句长集中在 1–10 词，采用"词库概念标注 + 句式线索 + 局部词槽绑定 + 场景先验打分"足以覆盖。

---

## 二、理解流水线（Understanding Pipeline）

输入为 `SpeechInput` 返回的多条识别候选 `alternatives: { transcript, confidence }[]` 及当前场景 `SceneGrammar`。处理分七步：

```mermaid
flowchart LR
  A["1. N-best 候选输入"] --> B["2. 归一化与口语清理"]
  B --> C["3. 词库概念标注（最长匹配）"]
  C --> D["4. 意图识别（句式线索 + 场景先验）"]
  D --> E["5. 局部词槽绑定与否定作用域"]
  E --> F["6. 候选打分与上下文消歧"]
  F --> G["7. 输出 Understanding"]
```

### 第 1 步：N-best 候选输入
- 如果 `alternatives` 为空，或全部候选经 `tokenize` 后均为空数组，直接返回 `{ result: 'silence' }`。
- 对每条候选保留原始文本与识别器置信度 `confidence`（默认 `0`–`1`；`TypedSpeechInput` 为 `1`）。

### 第 2 步：归一化（Normalize）与口语清理
1. **字符级检测（在分词前）**：检测是否包含汉字（`\u4e00-\u9fff`），若包含则标记 `hasNonEnglish: true`（供第 4 步处理说中文的情况）。
2. **基础归一化**：调用 `tokenize(transcript)`：
   - 全部转小写，去除词首尾标点及词内撇号（`"it's"` → `"its"`，`"I'm"` → `"im"`，`"don't"` → `"dont"`）。
   - 阿拉伯数字 `0`–`100` 转英文数词（`3` → `three`，`21` → `["twenty", "one"]`），序数 `1st`–`10th` 转英文序数。
3. **去口头填充词（Filler Stripping）**：移除不承载语义的犹豫词（仅在它们不是唯一 token 且不构成有效词槽时移除）：
   - 填充词表：`um`, `uh`, `er`, `ah`, `eh`, `hmm`, `mm`, `like`（作犹豫词出现且前后无比较语境时）, `well`, `so`（句首单独出现时）, `oh`, `erm`。
   - 例：`"um well I want uh three apples"` → `["i", "want", "three", "apples"]`。
4. **相邻重复折叠（Stutter Collapse）**：儿童紧张口吃常重复词或起头半句，连续相同词折叠为一次（除非明显是表达叠加如 `"very very big"`）：
   - 例：`"a a red red cat"` → `["a", "red", "cat"]`。
5. **起头改口截断（Self-Repair Truncation）**：当一句话中出现明确的改口标记词（`no`, `wait`, `sorry`, `i mean`, `actually`）且前后都出现同一类别词槽（例如前后都是颜色或前后都是数量）时，以前半部分为被放弃的起头、保留改口后的片段；若整句本身就是自我纠正意图（例如单独说 `"No, blue"`），则走通用意图 `self_correct`。
   - 例：`"a red wait a blue cat"` → 主体保留 `["a", "blue", "cat"]`。

### 第 3 步：词库概念标注（Concept Tagging）
1. **多词短语最长匹配（Maximal Munch）**：先按 `3-gram` → `2-gram` → `1-gram` 扫描 token 序列，优先匹配复合概念：
   - 例：`"ice cream"` 标注为概念 `food:ice_cream`，不会拆成 `ice` + `cream`；
   - `"teddy bear"` 标注为 `toy:teddy_bear`，不会误标成动物 `animal:bear`；
   - `"polar bear"` 标注为 `animal:polar_bear`；
   - `"a lot of"` / `"lots of"` 标注为数量修饰 `quant:many`；
   - `"next to"` / `"in front of"` 标注为方位介词。
2. **模糊匹配与误识别别名匹配**：
   - 先查精确词形与复数形式（`cats` → `animal:cat`）；
   - 再查**场景优先误识别别名表**（见第八章，如小卖部里 `tree` → `num:3` 候选）；
   - 最后对长度 ≥ 4 的未匹配词使用 `withinOneEdit(token, surface)`，且限制编辑距离匹配只命中**当前场景词库**里的词，并记为较低匹配分（`0.8` vs 精确匹配 `1.0`）。
3. **保留未识别词清单 `unknownTokens`**：记录未命中任何概念也非功能停用词的 token，供打分惩罚和日志分析。

### 第 4 步：意图识别（Intent Detection = 句式线索 + 场景期望先验）
每条候选对**通用意图**与当前 `SceneGrammar.expectedIntents` 中的业务意图分别打分：

$$\text{IntentScore} = \text{PatternScore} + \text{SlotFitScore} + \text{ScenePrior} - \text{Penalty}$$

- **句式线索（PatternScore）**：
  - 疑问助动词句首（`is it`, `can it`, `does it`, `has it`, `are you`, `do you`）→ 强提示 `ask_yes_no` 或 `guess`；
  - 请求起手式（`can i have`, `may i have`, `i want`, `i would like`, `id like`, `give me`, `i need`, `please`）→ 强提示 `request`；
  - 给予起手式（`heres`, `here is`, `here are`, `here you are`, `have some`, `take this`, `try this`, `you can have`, `do you want`）→ 强提示 `offer`；
  - 否定排除起手式（`not`, `no`, `without`, `doesnt have`, `dont have`, `isnt`）→ 提示 `exclude` 或在 `describe` 内绑定否定极性。
- **词槽契合（SlotFitScore）**：识别出的概念类别是否符合该意图需要的词槽（例如同时出现 `num` + `food` 对 `request` 加分；出现 `color`/`size` + `animal` 对 `describe` 加分）。
- **场景期望先验（ScenePrior）**：委托明确声明当前轮期待哪些意图（例如失物招领期望 `['describe', 'refine', 'exclude']`，不期望 `request`）。当玩家只说裸词组 `"red cat"` 或 `"three apples"` 时，依靠场景先验即可唯一确定意图。
- **非英语 / 拼音处理**：若检测到汉字，或未识别出任何英语概念且命中常见拼音特征/连续 3 词以上未知词，返回 `understood` 以外的引导信号（`non_english` / `unknown`），由伙伴用英语+图片温柔引导，绝不扣分。

### 第 5 步：局部词槽绑定与否定作用域（Slot Binding & Negation Scope）
1. **数量词绑定**：数词或数量词（`a`, `an`, `one`…`twenty`, `some`, `many`, `two more`）绑定到紧随其后的第一个可数名词概念；若名词在前（中式语序 `"apple three"`），当没有后续名词时向前绑定最近的名词。
2. **形容词依附名词**：颜色、大小、情绪、材质等修饰词依附紧随其后的名词概念；若出现并列或中式倒装（`"cat red small"`），在无其他名词竞争时绑定同一主名词。
3. **配件连接词 `with` / `without`**：
   - `with <accessory>`（如 `"a dog with a hat"`, `"cat with glasses and a bell"`）将后面的服饰/特征绑定到 `accessories`（正极性）；
   - `without <accessory>` 或 `no <accessory>` / `doesnt have <accessory>`（如 `"no hat"`, `"without a hat"`）绑定到 `excludedAccessories`（负极性）。
4. **并列 `and`**：在 `request` 中拆分多项物品列表（`"two apples and a banana"` → `items: [{ item: 'apple', qty: 2 }, { item: 'banana', qty: 1 }]`）；在 `describe` 中合并多个颜色/特征（`"black and white"` → `colors: ['black', 'white']`）。
5. **否定作用域（Negation Scope）**：`not` / `no` / `isnt` / `doesnt` / `cant` 仅作用于紧随其后的 1 个属性或短语（遇到逗号、`but` 或下一句主语时结束作用域）：
   - 例：`"Not the big one, the small one"` → `excludedSizes: ['big']`, `size: 'small'`。
   - 例：`"It is not red, it is blue"` → `excludedColors: ['red']`, `color: 'blue'`。

### 第 6 步：候选打分与上下文消歧（Ranking & Contextual Disambiguation）
对 N-best 多条识别候选分别跑完第 2–5 步，按以下优先级选最佳理解结果：
1. 语义匹配完整度（命中必需词槽数量 > 命中可选词槽数量）；
2. 当前场景候选集先验（例如 `withinOneEdit` 或别名消歧后确实存在于当前委托物体里的词槽加权）；
3. 识别器 `confidence`（仅作为同分或相近分时的决胜因素）；
4. 未知词比例惩罚（未知词过多且无任何目标词槽时降为 `unknown`）。

### 第 7 步：输出 `Understanding`
按匹配结果划分为四种 **理解结果**（对应 `GLOSSARY.md`）：
- **`understood`（听懂）**：识别出明确意图，且该意图在当前委托下的**必需词槽**已齐备。
- **`partial`（半懂）**：识别出明确意图（或核心大类），但缺少推进下一步所需的必需词槽（例如在魔法小卖部只说了 `"Apples, please"` 没说数量，或在失物招领只说了 `"It's red"` 没说是猫还是狗），由居民触发**追问**。
- **`unknown`（没听懂）**：玩家开口了（`alternatives` 非空），但得分低于阈值，既对不上任何业务意图，也对不上通用意图。
- **`silence`（沉默）**：未检测到有效语音或输入为空。

---

## 三、通用意图（所有委托共用）

通用意图不消耗任务目标，但在所有委托任意回合都必须被优先识别并给出自然回应：

| 意图 ID | 含义 | 可接受说法示例（每类包含常见儿童口语） | 居民/伙伴回应策略 |
|---|---|---|---|
| `greet` | 问候 | `hello`, `hi`, `hi there`, `good morning`, `good afternoon`, `good evening`, `hey` | 微笑招手回应问候，重申当前委托情境 |
| `bye` | 告别 | `bye`, `bye bye`, `goodbye`, `see you`, `see you later` | 友好道别并询问是否暂时离开 |
| `thank` | 感谢 | `thank you`, `thanks`, `thank you very much`, `thanks a lot`, `thx` | `"You're welcome!"` |
| `affirm` | 肯定 | `yes`, `yeah`, `yep`, `yup`, `sure`, `ok`, `okay`, `of course`, `right`, `thats right`, `correct`, `yes it is`, `yes please`, `uh huh` | 确认当前追问或猜测分支 |
| `deny` | 否定 | `no`, `nope`, `nah`, `no way`, `not really`, `no thanks`, `no thank you`, `wrong`, `no it isnt` | 否定当前确认项，回到等待补充 |
| `repeat` | 请居民重复 | `pardon`, `sorry`, `what`, `again`, `again please`, `say it again`, `say that again`, `one more time`, `what did you say`, `i didnt hear` | 居民放慢语速再说一次上一句话 |
| `help` | 向伙伴求助 | `help`, `help me`, `can you help me`, `i dont know`, `dont know`, `no idea`, `im not sure`, `not sure`, `hint`, `hint please`, `give me a hint`, `what should i say` | 立即把**提示阶梯**推进一级 |
| `self_correct` | 自我纠正 | `no i mean ...`, `wait ...`, `sorry ...`, `not X, Y`, `i mean ...`, `change to ...` | 覆盖上一回合（或本句前半）的对应词槽 |

### 非英语与无关内容的处理
1. **说中文或拼音式英文**：
   - 触发条件：包含汉字；或连续多个 token 命中常见拼音混淆且零英语概念。
   - 响应：结果记为 `unknown`（附 `reason: 'non_english'`）。伙伴出现温和动作（如指指耳朵微笑），用英语说 `"Try in English! Look at the picture!"` 并立即展示第 1 级图片提示。**不扣星、不惩罚**。
2. **无关英语内容（`out_of_scope`）**：
   - 如玩家在失物招领说 `"I like Minecraft"` 或 `"banana airplane"`。
   - 响应：结果为 `unknown`（附 `reason: 'out_of_scope'`）。居民做歪头困惑表情（如 `"Hmm? I didn't catch that..."`），连续 2 次触发提示阶梯升级。

---

## 四、四种说话目的各自的意图与句式

### 4.1 描述类（小游戏类型：失物招领）

- **业务意图**：
  - `describe`：完整或部分描述目标物体/动物（必需词槽：至少命中 `entity` 或 `color`/`size`/`accessory` 中的有效区分信息；若只命中属性但缺实体或不足以区分，则视候选集唯一性判 `understood` 或 `partial`）。
  - `refine`：在居民追问后补充单个或多个属性（此时只说 `"small"`、`"blue"`、`"with a hat"` 也判 `understood`）。
  - `exclude`：通过否定排除干扰项（`"Not the big one"`, `"It doesn't have a hat"`, `"No glasses"`）。
- **核心词槽**：`entity`（动物/物品）、`color` / `colors`、`size`、`comparativeSize`（`bigger` / `smaller`）、`accessories`（正极性配件/特征）、`excludedAccessories`（负极性配件）、`excludedColors`、`excludedSizes`、`pattern`（条纹/斑点等）、`quantity`、`referent`（`it` / `one` / `that one`）。

#### 可接受说法（≥ 25 种）
1. 裸词组（名词+属性）：`"red cat"` / `"small dog"`
2. 中式倒装词组：`"cat red"` / `"dog small hat"`
3. 仅带冠词：`"a red cat"` / `"an orange fox"`
4. 多属性连用：`"a small red cat"` / `"big white fluffy rabbit"`
5. 带配件 `with`：`"a cat with a hat"` / `"small yellow duck with glasses"`
6. 双颜色：`"a black and white cow"` / `"brown and white dog"`
7. 主系表完整句：`"It is a red cat."` / `"It's a small dog."`
8. 缩写主系表省略冠词：`"It's red cat."` / `"It small dog."`
9. 拆分两句：`"It's a cat. It's red."` / `"It's small. And it has a hat."`
10. 使用 `has` / `has got`：`"It has a blue hat."` / `"The dog has got big ears."`
11. 使用 `wear` / `wearing`：`"The cat is wearing a red scarf."` / `"It wears glasses."`
12. 使用 `There is`：`"There is a green frog with a crown."`
13. 指代词 `the one` / `that one`：`"The red one"` / `"That small one with glasses"`
14. 指代词 `it` 在追问后回答：`"It is small."` / `"It's blue."`
15. 仅颜色/大小（用于 `refine` 追问回合）：`"red"` / `"the big one"` / `"small"`
16. 仅配件（用于 `refine`）：`"with a hat"` / `"a red scarf"` / `"blue glasses"`
17. 否定排除大小/颜色：`"Not the big one."` / `"It is not blue."` / `"Not red, yellow."`
18. 否定排除配件：`"It doesn't have a hat."` / `"No hat."` / `"Without glasses."`
19. 否定 + 肯定组合：`"Not the blue cat, the red cat."`
20. 比较级表达：`"The smaller one."` / `"A bigger dog."`
21. 带多余礼貌/口语前缀：`"OK, it is a red cat, please."` / `"Look, a yellow bird!"`
22. 单复数或主谓一致小瑕疵：`"It have a hat."` / `"A small cats."`
23. 带位置特征：`"A cat with spots."` / `"A frog with big eyes."`
24. 带情感修饰词：`"A cute little pink pig."`
25. 含数量的描述：`"A monster with three eyes."` / `"Two small kittens."`
26. 强调句/感叹句：`"I see a red cat!"` / `"Look at the little brown bear!"`

#### 必须判为「半懂」或「没听懂」的说法及理由
| 示例说法 | 理解结果 | 理由 |
|---|---|---|
| `"It is red."`（首轮无上下文且候选里有红猫和红狐狸） | `partial`（半懂） | 拿到颜色词槽，但缺实体 `entity`，需追问 `"What animal is it?"` |
| `"A cat."`（候选里有 3 只不同颜色的猫） | `partial`（半懂） | 拿到 `entity`，但无法消除歧义，需追问 `"What color is it?"` 或 `"Big or small?"` |
| `"It is big."`（首轮有多个大动物） | `partial`（半懂） | 只有大小，缺实体或进一步特征 |
| `"A hat."`（首轮要找宠物，玩家只说了配件） | `partial`（半懂） | 若当前候选只有一个戴帽子的宠物可追问确认；否则追问 `"Who is wearing the hat?"` |
| `"It is a cat"` vs `"I have a cat"`（若只表达自己有猫但信息仍含糊） | `partial` | 识别为提到 `cat`，追问特征以锁定目标 |
| `"I like cats."`（纯表达喜好，未指向任何特征且无新区分） | `unknown`（首轮）或按 `partial` 追问 | 若明显在闲聊且有未识别偏好动词，按策略引导回描述特征 |
| `"Yes"` / `"OK"`（首轮未有任何选项时） | `partial` / `unknown` | 没有可供确认的描述内容，居民反问 `"Tell me what it looks like!"` |
| `"Red blue green"`（无目标名词且多颜色相互矛盾无 `and`） | `unknown` | 无法确定究竟是什么颜色组合 |

---

### 4.2 请求类（小游戏类型：魔法小卖部）

- **业务意图**：
  - `request`：向店主索要物品和数量（必需词槽：`items: Array<{ item, quantity }>`，其中默认允许裸名词在 `quantity` 缺失时触发追问）。
  - `modify_request`：加减或改数量（`"one more"`, `"no, three"`, `"make it four"`）。
  - `cancel_request`：取消刚才或全部要的东西（`"never mind"`, `"no more"`, `"put it back"`）。
- **核心词槽**：`items`（`item`, `quantity`, `quantityType`: exact / indefinite `some`/`a lot of`, `color`/`size` 可选修饰）、`delta`（`+1` / `-1`）、`targetItem`。

#### 可接受说法（≥ 25 种）
1. 极简数词+物品：`"three apples"` / `"two fish"`
2. 带 `please`：`"Three apples, please."` / `"Please, three apples."`
3. 冠词表达数量 1：`"an apple"` / `"a banana, please"`
4. 不定数量词：`"some milk"` / `"some honey, please"` / `"a lot of berries"`
5. 标准礼貌问句：`"Can I have three apples?"` / `"Can I have three apples, please?"`
6. `May I` / `Could I` 礼貌问句：`"May I have two carrots?"` / `"Could I have a lemon?"`
7. `I want` 表达：`"I want three apples."` / `"I want an egg, please."`
8. `I'd like` 表达：`"I'd like two bananas."` / `"I would like some water."`
9. `I need` 表达：`"I need four mushrooms."` / `"We need one pumpkin."`
10. `Give me` 直接口语：`"Give me three apples."` / `"Give me a cake, please."`
11. `How about` / `One ...`：`"One bread, please."`
12. 中式语序（数词在后）：`"apple three"` / `"I want apple three, please"`
13. 单复数错误（核心容错）：`"three apple"` / `"one apples"` / `"two tomato"`
14. 冠词缺失：`"want apple"` / `"have milk, please"`
15. 多项并列请求：`"Two apples and a fish."` / `"I'd like two apples and three eggs, please."`
16. 三项并列请求：`"One apple, two bananas, and a pear."`
17. 带颜色/大小修饰的物品请求：`"Two red apples, please."` / `"One big pumpkin."`
18. 请求再加一个（`modify_request`）：`"One more, please."` / `"Two more apples."` / `"Another one."` / `"Another apple, please."`
19. 直接改数量（`modify_request`）：`"No, three apples."` / `"Sorry, four."` / `"Make it five."` / `"Change to two."`
20. 去掉一个（`modify_request`）：`"One less."` / `"Just two."` / `"Only one, please."`
21. 取消请求（`cancel_request`）：`"No more."` / `"Never mind."` / `"Cancel that."` / `"I don't want it."` / `"Put it back."`
22. 仅报数量（用于店主追问 `"How many?"` 后）：`"three"` / `"three, please"` / `"just one"` / `"some"`
23. 仅报物品（开启追问）：`"apples"` → 店主追问数量
24. 错把不可数当可数：`"two milks"` / `"three waters"`（听懂并给 2 瓶牛奶 / 3 杯水，同时复述 `"Two bottles of milk!"`）
25. 用指示词结合场景（当柜台只有高亮配方目标且说完其他属性时）：`"I want the red ones, three."`
26. 带确认词前缀：`"OK, can I have five strawberries?"`

#### 必须判为「半懂」或「没听懂」的说法及理由
| 示例说法 | 理解结果 | 理由 |
|---|---|---|
| `"Apples, please."` / `"I want apple."`（可数物品未说数量且不在追问后） | `partial`（半懂） | 拿到物品词槽，缺数量，店主追问 `"How many apples do you want?"` |
| `"Three, please."`（首轮还没说要什么物品） | `partial`（半懂） | 拿到数量词槽，缺物品，店主追问 `"Three of what?"` |
| `"I'm hungry."`（在小卖部只说饿了没说要什么） | `partial` / `unknown` | 若理解到需求但未具体点单，店主回应 `"What would you like to buy?"` |
| `"Can I have?"` / `"I want."`（句子没说完） | `unknown` | 缺物品与数量，没有有效词槽 |
| `"Two blue"`（只有数字和颜色，没有物品名且店主商品不能只靠颜色唯一确定） | `partial` | 追问 `"Two blue what?"` |
| `"Zero apples."`（请求数量为 0） | `unknown` / 特殊提示 | 店主困惑笑：`"Zero? So you don't want any?"` |
| `"Apple banana"`（无任何连接词或数量、无法判断是要各 1 个还是混乱词堆，在非单数清晰语境下） | `partial` | 追问 `"Do you want one apple and one banana? How many?"` |

---

### 4.3 提问类（小游戏类型：猜猜我是谁）

- **业务意图**：
  - `ask_yes_no`：询问隐藏生物的属性、能力、习性、外观特征或食物偏好（必需词槽：至少 1 个有效提问维度 `attribute` / `ability` / `feature` / `diet` / `habitat`）。
  - `guess`：直接猜测生物名字（必需词槽：`species`）。
- **核心词槽**：`questionForm`（`be` / `can` / `do_have` / `do_like` / `do_live`）、`color`、`size`、`ability`（`fly`, `swim`, `jump`, `climb`, `run`, `sing`…）、`feature`（`wings`, `tail`, `big_ears`, `spots`, `stripes`, `four_legs`, `horns`, `shell`…）、`diet` / `likes`（`carrots`, `fish`, `bananas`, `grass`, `meat`…）、`habitat`（`water`, `tree`, `farm`, `sky`…）、`species`（最终猜测的动物名）。

#### 可接受说法（≥ 25 种）
1. `Is it + 颜色`：`"Is it green?"` / `"Is it black and white?"`
2. `Is it + 大小/特征形容词`：`"Is it big?"` / `"Is it small?"` / `"Is it cute?"` / `"Is it tall?"`
3. `Is he / Is she` 代词提问：`"Is he yellow?"` / `"Is she small?"`
4. 省略 `Is` 的升调短问：`"Green?"` / `"Big?"` / `"Fly?"`
5. `Can it + 能力动词`：`"Can it fly?"` / `"Can it swim?"` / `"Can it jump?"`
6. `Can it + 多个能力`：`"Can it swim or fly?"`（提取两个待确认能力）
7. `Does it have + 身体部位/特征`：`"Does it have wings?"` / `"Does it have a long tail?"`
8. `Has it got + 特征`（英式常见）：`"Has it got big ears?"` / `"Has it got four legs?"`
9. 缺助动词但有 `have`：`"It have wings?"` / `"Have tail?"`
10. `Does it like + 食物`：`"Does it like carrots?"` / `"Does it like fish?"`
11. `Does it eat + 食物`：`"Does it eat bananas?"` / `"Does it eat grass?"`
12. `Does it live + 地点`：`"Does it live in water?"` / `"Does it live on a farm?"` / `"Does it live in trees?"`
13. `Is it in + 地点`：`"Is it in the water?"`
14. `Does it + 动作习惯`：`"Does it climb trees?"` / `"Does it run fast?"`
15. 直接问句猜测 `Is it a/the + 动物`：`"Is it a frog?"` / `"Is it the parrot?"`
16. 完整猜测句 `I think` / `My guess`：`"I think it's a rabbit."` / `"It's a frog!"`
17. 极简单词猜测：`"Frog!"` / `"Parrot?"` / `"A monkey!"`
18. 问数量特征：`"Does it have two legs?"` / `"Does it have four legs?"`
19. 问表面花纹：`"Does it have spots?"` / `"Is it striped?"` / `"Does it have stripes?"`
20. 问声音或习性：`"Can it sing?"` / `"Can it talk?"`
21. 带比较级提问：`"Is it bigger than a cat?"` / `"Is it smaller than a dog?"`
22. 中式倒装疑问：`"It can fly?"` / `"It is green?"` / `"Have long nose?"`
23. 误用 `Is it` 配动词（儿童极常见！）：`"Is it fly?"` / `"Is it can swim?"` / `"Is it have wings?"`（意思完全清楚，判 `understood`，居民用正确句式复述答复！）
24. 误用 `Do` 代替 `Does`：`"Do it have a tail?"` / `"Do it like apples?"`
25. 含配件的动物猜测（若隐藏角色带装饰）：`"Is it the frog with a hat?"`
26. 否定式反问：`"Can't it fly?"` / `"Isn't it green?"`

#### 居民 Yes / No 答句与复述模板
| 玩家提问方式 | 隐藏生物为真时（Yes） | 隐藏生物为假时（No） |
|---|---|---|
| `Is it <adj>?`（含 `"Is it green?"` / `"It is green?"`） | `"Yes, it is! It is green."` | `"No, it isn't. It's not green."` |
| `Can it <verb>?`（含 `"Is it fly?"` / `"Fly?"`） | `"Yes, it can! It can fly."` | `"No, it can't. It cannot fly."` |
| `Does it have <feat>?`（含 `"Has it got..."`） | `"Yes, it does! It has wings."` | `"No, it doesn't. It doesn't have wings."` |
| `Does it like/eat <food>?` | `"Yes, it does! It likes carrots."` | `"No, it doesn't. It doesn't like carrots."` |
| `Does it live <place>?` | `"Yes, it does! It lives in water."` | `"No, it doesn't. It doesn't live in water."` |
| `guess`（`"Is it a frog?"` / `"Frog!"`） | `"Yes! Good guess! It's a frog!"` | `"No, it's not a frog! Keep asking!"` |

#### 必须判为「半懂」或「没听懂」的说法及理由
| 示例说法 | 理解结果 | 理由 |
|---|---|---|
| `"What is it?"` / `"Who are you?"` / `"Tell me!"` | `unknown`（非是非问句） | 本玩法要求用是非问题排除，居民俏皮拒绝并提示：`"Haha, that's a secret! Ask me yes-or-no questions! Like 'Can it fly?'"` |
| `"What color is it?"` | `unknown` / `partial` | 同上，引导改问 `"Is it red?"` 或 `"Is it blue?"` |
| `"Is it?"` / `"Can it?"` / `"Does it have?"` | `partial`（半懂） | 仅有疑问框，缺少属性/能力/特征词槽，追问 `"Is it what? Big or small?"` |
| `"Color?"` / `"Animal?"` | `partial`（半懂） | 只说了类别词而非具体属性值，追问具体选项 |
| `"I like frogs."`（不是提问也不是明确猜测，若无猜测线索） | `partial` / `unknown` | 居民追问 `"Are you guessing? Say 'Is it a frog?'"` |

---

### 4.4 回应类（小游戏类型：帮帮忙）

- **业务意图**：
  - `offer`：从背包或场景中给出物品回应居民的需求（必需词槽：`item`，可选 `quantity`、`color`/`temp` 修饰）。
  - `ask_need`：在行动前关心询问居民怎么了（`"What's wrong?"`, `"Are you cold?"`, `"Are you hungry?"`）。
- **核心词槽**：`item`、`quantity`、`recipient`（`you`）、`condition`（`cold`, `hungry`, `thirsty`, `wet`, `sleepy`…）。

#### 可接受说法（≥ 25 种）
1. 极简物品名：`"scarf"` / `"water"`
2. 带冠词物品：`"a scarf"` / `"an umbrella"` / `"some water"`
3. 标准递物句 `Here's`：`"Here's a scarf."` / `"Here is a coat."`
4. 复数/多物品 `Here are`：`"Here are some cookies."` / `"Here are two apples."`
5. 礼貌递物 `Here you are` / `Here you go`：`"Here you are, a scarf."` / `"Water, here you go!"`
6. `You can have`：`"You can have this umbrella."` / `"You can have my hat."`
7. `Have some / Have a`：`"Have some water!"` / `"Have an apple!"`
8. 询问给予 `Do you want`：`"Do you want a blanket?"` / `"Do you want some hot soup?"`
9. 提议给予 `Would you like`：`"Would you like some tea?"`
10. `Try this` / `Take this`：`"Try this coat."` / `"Take this umbrella!"` / `"Take a flashlight."`
11. `Use this`：`"Use this key!"` / `"Use the bandage."`
12. `Put on`（穿戴类物品）：`"Put on a sweater!"` / `"Put on this scarf."`
13. `Drink` / `Eat`（饮食类物品）：`"Drink some water!"` / `"Eat a sandwich!"`
14. `I give you`（中式常用）：`"I give you a coat."` / `"Give you water."`
15. `This is for you`：`"This scarf is for you."` / `"For you, a blanket!"`
16. `How about`：`"How about some juice?"`
17. 带原因组合（共情+给予）：`"You are cold. Here is a scarf."` / `"I'm giving you a coat because you are cold."`
18. 带形容词修饰：`"Here's a warm blanket."` / `"Have some cold water."`
19. 带数量：`"Here are three bananas."` / `"Take two bandages."`
20. 带 `please`：`"Take this umbrella, please."` / `"A pillow, please."`
21. 缺冠词/单复数误差：`"Here is scarf."` / `"Have a water."` / `"Take two cookie."`
22. `I have` 引出提供：`"I have a flashlight for you!"` / `"I got an apple."`
23. 询问状态（`ask_need`）：`"What's wrong?"` / `"Are you okay?"` / `"Are you hungry?"`
24. 确认需求并递物：`"Are you thirsty? Have some water."`
25. 用指示词 `this` 搭配选中物品（仅当界面上玩家明确高亮/捧着一件物品时，结合场景上下文绑定；未选中任何物品时判 `partial` 追问名称）：`"Take this!"` / `"Here you go!"`

#### 物品属性 × 居民需求「合适性」规则表（解决 vs 误会剧情）
| 居民需求（状态） | 满足条件（合适物品属性） | 合适物品示例 | 不合适物品触发的**搞笑误会**示例 |
|---|---|---|---|
| `cold`（冷） | `warmth: true`（保暖衣物/热饮热食） | `scarf`, `coat`, `sweater`, `blanket`, `gloves`, `hot_soup`, `tea` | 给 `ice_cream` / `fan`（或背包中有肥皂时对怕冷居民说 `soap`）→ 居民吃了一口浑身发抖打个大喷嚏或吹出泡泡，帽子飞起来，同时复述：`"Brrr! Ice cream is cold! I need something warm!"` / `"Oops! Soap is not warm!"` |
| `hot`（热） | `cooling: true`（降温/冷饮） | `fan`, `ice_cream`, `cold_water`, `juice`, `hat`（遮阳） | 给 `coat` / `blanket` → 居民热得冒出卡通蒸汽，复述：`"Whoa, a thick coat?! I'm even hotter now!"` |
| `hungry`（饿） | `edible: true` | `apple`, `bread`, `sandwich`, `cake`, `banana`, `soup`, `cookies` | 给 `stone` / `shoe` / `soap` → 居民咬不动或吹出泡泡，复述：`"Oops! A shoe is not food!"` |
| `thirsty`（渴） | `drinkable: true` | `water`, `juice`, `milk`, `tea`, `lemonade` | 给 `bread` / `crackers` → 居民越吃越渴咳嗽吐舌头，复述：`"Cough! Bread is so dry! I need something to drink!"` |
| `rainy` / `wet`（淋雨） | `rain_gear: true` | `umbrella`, `raincoat`, `boots`, `towel` | 给 `sunglasses` / `paper_fan` → 雨水把眼镜冲花，复述：`"Sunglasses in the rain? I'm still all wet!"` |
| `dark` / `scared`（怕黑） | `light_source: true` | `flashlight`, `lantern`, `candle`, `lamp` | 给 `pillow` / `sunglasses` → 戴上墨镜更黑了，撞翻小花盆，复述：`"Oh no, sunglasses make it even darker!"` |
| `sleepy` / `tired`（困/累） | `rest_gear: true` | `pillow`, `blanket`, `bed`, `teddy_bear` | 给 `drum` / `alarm_clock` → 自己敲响大鼓吓一跳，复述：`"Boom! A drum wakes me up!"` |
| `hurt` / `cut`（擦伤） | `first_aid: true` | `bandage`, `medicine`, `ice_pack` | 给 `candy` / `scissors` → 笑着把剪刀推远，复述：`"Whoa, no scissors! Maybe a bandage?"` |
| `dirty` / `messy`（脏） | `cleaning: true` | `soap`, `towel`, `water`, `brush` | 给 `mud` / `cake` → 脸上粘更多奶油，复述：`"Haha, cake makes my face even messier!"` |
| `bored`（无聊） | `play_item: true` | `ball`, `kite`, `book`, `puzzle`, `teddy_bear` | 给 `broom` / `homework` → 假装扫地打哈欠，复述：`"A broom? Let's play with a toy!"` |

#### 必须判为「半懂」或「没听懂」的说法及理由
| 示例说法 | 理解结果 | 理由 |
|---|---|---|
| `"Here you are."` / `"Take this."`（背包未选定唯一高亮物品，也没说出物品名） | `partial`（半懂） | 拿到给予意图，但缺 `item` 词槽，居民追问 `"What is it? What are you giving me?"` |
| `"I am cold."`（玩家把居民状态重复了一遍，没提供物品） | `partial` / `unknown` | 居民点头接话：`"Yes, I'm freezing! What can keep me warm?"` |
| `"I want a scarf."`（极易与请求混淆的句式，在帮帮忙场景里若说完无给予动作提示） | `partial` | 确认意图：`"Wait, do you want to give me a scarf?"` |
| `"Three"`（只有数字没有物品） | `partial` | 追问 `"Three of what?"` |

---

## 五、复述生成规则（Recast Generation）

复述是游戏核心教学机制：居民在做出剧情反应（正确推进或搞笑误会）时，必须同步说出一句自然、简短、语法完全正确的英文复述。

### 5.1 语法修正辅助规则
1. **不定冠词 `a` / `an`**：单数可数名词前若发音以元音开头（`apple`, `egg`, `orange`, `elephant`, `owl`, `umbrella`, `ice cream`, `octopus`, `iguana`, `ant`, `alligator` 或形容词 `orange`, `old`, `angry`, `open`, `ugly` 开头），用 `an`，其余用 `a`。
2. **数词与名词单复数一致**：
   - `quantity === 1`：用单数（或不可数保留原形）；
   - `quantity > 1`：查词库 `plural` 字段（含不规则复数 `fish` → `fish`、`sheep` → `sheep`、`mouse` → `mice`、`foot` → `feet`、`tooth` → `teeth`、`child` → `children`、`goose` → `geese`、`fox` → `foxes`、`tomato` → `tomatoes`、`strawberry` → `strawberries`）。
3. **不可数名词处理**：`water`, `milk`, `juice`, `tea`, `bread`, `rice`, `soup`, `honey`, `cheese`, `ice_cream`, `butter`, `sugar` 前不加 `a`/`an`、不加 `-s`；若玩家说了数字（如 `"two waters"`），复述为 `"Two cups of water!"` 或 `"Some water!"`。

### 5.2 各意图复述模板
- **`describe`**：
  - 含动物与属性：`"Oh, {a/an} {size} {color} {entity}{with_accessories}!"`
    - 例：玩家说 `"cat red hat"` → 居民复述：`"Oh, a red cat with a hat! Let me check!"`
  - 含排除属性：`"Got it! Not {excluded}, {a/an} {entity} {with_accessories}."`
- **`request`**：
  - 单项：`"Sure! Here {is/are} {qty_and_noun} for you!"`
    - 例：玩家说 `"I want apple three"` → 店主复述：`"Sure! Here are three apples for you!"`
  - 不可数：`"Sure! Here is some {noun} for you!"`
  - 多项：`"Okay! {item1} and {item2}, coming right up!"`
- **`ask_yes_no`**：
  - 见 4.3 节答句模板，如玩家说 `"Is it fly?"` → 居民复述：`"Yes, it can! It can fly!"` / `"No, it can't fly."`
- **`offer`**：
  - 合适时：`"Thank you! {Here's / That's} {a/an/some} {adj} {item}! Just what I need!"`
    - 例：玩家说 `"give you scarf"` → 居民复述：`"Oh, thank you for the scarf! Now I'm warm!"`
  - 搞笑误会时：`"Whoa, {a/an/some} {item}?! {funny_reaction} Maybe I need something {needed_adj}!"`

---

## 六、追问规则（Clarification Prompts）

当理解结果为 `partial`（半懂）时，居民根据缺失词槽发出自然追问，不判错、不重置已拿到的数据（已拿到的词槽保留在当前对话状态中，下一回合 `refine` 直接合并）：

| 意图 | 缺失情况 | 居民追问模板（带动作提示） |
|---|---|---|
| `describe` | 缺 `entity`（只说了颜色/大小） | `"It's {color/size}, got it! What animal is it?"` |
| `describe` | 缺区分属性（候选中有多只同种动物） | `"I see a few {entity_plural} here! Is it {optionA} or {optionB}?"` |
| `describe` | 仍重名（需要配件区分） | `"Hmm, both are {color} {entity_plural}! Does it have {accA} or {accB}?"` |
| `request` | 缺 `quantity`（只说了物品） | `"Sure, {item_plural}! How many do you want?"` |
| `request` | 缺 `item`（只说了数量） | `"{number} of what? Look at the shelf!"` |
| `ask_yes_no` | 仅有框架缺特征（`"Is it?"`） | `"Is it what? You can ask about its color, size, or what it can do!"` |
| `offer` | 只有递出动作缺 `item`（`"Here you are"`） | `"Ooh, what are you giving me?"` |

---

## 七、提示阶梯数据规范

每个委托配置中必须定义三级渐进提示，且第 3 级只给**1 条典型参考示范**（用于兜底，不限制玩家说别的合法组合）：

```ts
export interface HintLadder {
  /** 第 1 级：画面引导（高亮区域、属性对比图或需求气泡图标 ID） */
  visualCueId: string;
  /** 第 2 级：关键词气泡（1–3 个核心英文词，如 ['small', 'red', 'cat']） */
  keywords: readonly string[];
  /** 第 3 级：伙伴悄悄示范的一句完整英文（供沉默或连续 2 次没听懂时使用） */
  modelSentence: string;
}
```

触发时机：
1. 沉默（5 秒未开口）→ 升级 1 级提示；
2. 连续 2 次 `unknown`（没听懂）→ 升级 1 级提示；
3. 第 3 级时，伙伴动画探出并朗读 `modelSentence`（TTS），此时玩家照着说出来同样正常推进剧情，并标记本回合 `usedModelSentence: true`（供星级与家长端提示依赖度统计）。

---

## 八、ASR 误识别容错与上下文消歧

### 8.1 儿童嗓音 / 中国学习者高频误识别别名表（≥ 60 条）

针对 6–10 岁中国儿童使用 iPad Safari `webkitSpeechRecognition` 时常见的发音偏差（`th` 读成 `s`/`t`/`f`、`r`/`l` 混淆、`v`/`w` 混淆、长短元音不分、清浊辅音混用、词尾吞音），词库与规则引擎内置以下映射（按目标标准词索引，已覆盖至少 70 组常见高频词汇）：

| 类别 | 目标标准词 | 常见误识别词（全部小写、去撇号） |
|---|---|---|
| 数字 | `one` | `won`, `want`, `wan` |
| 数字 | `two` | `to`, `too`, `do`, `tu` |
| 数字 | `three` | `tree`, `free`, `siri`, `sree` |
| 数字 | `four` | `for`, `ford`, `fall`, `fo` |
| 数字 | `five` | `fine`, `fight`, `fife`, `wife` |
| 数字 | `six` | `sex`, `sick`, `sicks`, `fix` |
| 数字 | `seven` | `heaven`, `saven`, `sevin` |
| 数字 | `eight` | `ate`, `eat`, `aid`, `age` |
| 数字 | `nine` | `night`, `line`, `mine`, `nice` |
| 数字 | `ten` | `tan`, `then`, `tin`, `pen` |
| 颜色 | `red` | `read`, `rat`, `led`, `head`, `ride` |
| 颜色 | `blue` | `brew`, `glue`, `blew`, `blow`, `flu` |
| 颜色 | `green` | `grin`, `grain`, `clean`, `glean` |
| 颜色 | `yellow` | `jello`, `hello`, `fellow`, `yell` |
| 颜色 | `white` | `wide`, `right`, `light`, `wait`, `why` |
| 颜色 | `black` | `back`, `block`, `bark`, `blank`, `blake` |
| 颜色 | `pink` | `pick`, `pig`, `think`, `ink`, `ping` |
| 颜色 | `brown` | `crown`, `drown`, `blown`, `round` |
| 颜色 | `orange` | `arrange`, `oranges`, `oring` |
| 颜色 | `purple` | `people`, `paper`, `pop`, `purples` |
| 颜色 | `gray` | `grey`, `great`, `grade`, `play` |
| 大小 | `big` | `pig`, `dig`, `pick`, `bag`, `peg` |
| 大小 | `small` | `smell`, `smile`, `smart`, `mall` |
| 大小 | `tall` | `toy`, `call`, `tell`, `doll` |
| 大小 | `short` | `shirt`, `shot`, `sort`, `shut` |
| 大小 | `long` | `wrong`, `lung`, `along`, `song` |
| 动物 | `cat` | `cut`, `cap`, `kite`, `cart`, `ket` |
| 动物 | `dog` | `duck`, `dark`, `dock`, `dig`, `dot` |
| 动物 | `fish` | `fist`, `fresh`, `dish`, `wish`, `face` |
| 动物 | `bird` | `bed`, `bad`, `but`, `birth`, `board` |
| 动物 | `frog` | `fog`, `flag`, `flock`, `rock`, `flog` |
| 动物 | `duck` | `dark`, `dog`, `luck`, `deck`, `tuck` |
| 动物 | `pig` | `big`, `pick`, `peg`, `dig` |
| 动物 | `cow` | `car`, `how`, `call`, `cowl`, `now` |
| 动物 | `sheep` | `ship`, `cheap`, `sleep`, `sheet`, `shop` |
| 动物 | `bear` | `pear`, `beer`, `hair`, `bare`, `pair` |
| 动物 | `fox` | `box`, `folks`, `forks`, `socks` |
| 动物 | `owl` | `our`, `out`, `all`, `howl` |
| 动物 | `mouse` | `mouth`, `house`, `moss`, `mice` |
| 动物 | `rabbit` | `robot`, `habit`, `rapid`, `rub it` |
| 动物 | `bee` | `be`, `pea`, `tea`, `see` |
| 动物 | `horse` | `house`, `hose`, `force`, `hoarse` |
| 食物 | `apple` | `able`, `april`, `app`, `maple` |
| 食物 | `pear` | `bear`, `pair`, `care`, `hair` |
| 食物 | `bread` | `red`, `brad`, `bled`, `dead`, `bed` |
| 食物 | `cake` | `kick`, `cook`, `take`, `bake`, `coke` |
| 食物 | `milk` | `meal`, `silk`, `mill`, `melt` |
| 食物 | `egg` | `ache`, `age`, `beg`, `leg` |
| 食物 | `water` | `what`, `walter`, `order`, `daughter` |
| 食物 | `juice` | `use`, `choose`, `shoes`, `jews` |
| 食物 | `soup` | `soap`, `super`, `suit`, `scoop` |
| 食物 | `tea` | `t`, `tee`, `see`, `key` |
| 食物 | `rice` | `lice`, `nice`, `ice`, `rise` |
| 食物 | `cheese` | `trees`, `cheers`, `please`, `keys` |
| 服饰 | `hat` | `hot`, `had`, `hit`, `heart`, `head` |
| 服饰 | `coat` | `cold`, `goat`, `code`, `boat`, `cute` |
| 服饰 | `scarf` | `staff`, `scar`, `cough`, `sky`, `scaff` |
| 服饰 | `glasses` | `grass`, `classes`, `glass`, `gloves` |
| 服饰 | `shoes` | `choose`, `juice`, `shows`, `sues` |
| 服饰 | `gloves` | `loves`, `glasses`, `clubs`, `glows` |
| 服饰 | `umbrella` | `armchair`, `cinderella`, `umbrellas` |
| 需求 | `cold` | `code`, `called`, `gold`, `coat`, `hold` |
| 需求 | `hot` | `hat`, `heart`, `hurt`, `not`, `hard` |
| 需求 | `hungry` | `angry`, `hungary`, `ugly`, `hurry` |
| 需求 | `thirsty` | `thirty`, `first`, `dirty`, `thursday` |
| 需求 | `tired` | `tried`, `tied`, `tire`, `tiredly` |
| 需求 | `wet` | `wait`, `white`, `what`, `red`, `vet` |
| 能力 | `fly` | `fry`, `dry`, `cry`, `try`, `flag` |
| 能力 | `swim` | `sweet`, `swing`, `slim`, `stream` |
| 能力 | `jump` | `jam`, `dump`, `pump`, `junk` |
| 能力 | `wings` | `wins`, `winds`, `rings`, `things` |
| 能力 | `tail` | `tell`, `tall`, `sale`, `nail`, `trail` |
| 功能 | `yes` | `yeah`, `yet`, `guess`, `yes sir` |
| 功能 | `please` | `cheese`, `police`, `place`, `peace`, `freeze` |
| 功能 | `here` | `hear`, `ear`, `hair`, `near` |

### 8.2 上下文消歧规则（Contextual Disambiguation）
同一个误识别词在不同委托可能指向不同真词，规则如下：
0. **精确词优先原则（Layered Exact-Match Priority）**：候选先分两层——主层（`exact` / `synonym`）与别名层（`alias`）。**玩家说出的真实英文词必须优先保留**，才能忠实触发剧情**误会**与**复述**；别名只用来修正识别器对未命中词或明确句法错位的误听。仅当存在主层匹配且某个别名的上下文分高于主层，同时满足以下任一覆盖条件时，才允许别名替换主层：
   - **条件 A（场景白名单）**：主层概念不在当前 `vocabulary` 中而别名概念在 `vocabulary` 中，且不属于“主层是修饰词（`color`/`size`/`shape`/`number`/`quantifier`）并紧跟名词或形容词链”的情况（防止 `"Two red apples"` 里的 `red` 被改写成 `bread`）。例：脏手场景（含 `soap` 无 `soup`）里误识别的 `"soup"` 覆盖为 `item:soap`；但在背包同时有 `soap` 的怕冷场景里，说 `"Here is some soap"` 保留 `item:soap` 以触发误会。
   - **条件 B1（名词槽）**：前一个词是冠词/指示词（`a`/`an`/`the`/`this`/`that`/`some`/`my`/`your`/`heres`）、后续无名词或形容词、主层属于非名词词类（`feeling`/`polite`/`preposition`/`ability`/`shape`）而别名属于具体名词类（`food`/`clothing`/`toy_school`/`home_item`/`animal`）。例：`"Here is a cold"` → `clothing:coat`，而 `"A cute little pink pig"` 因后接形容词链保留 `shape:cute`。
   - **条件 B2（修饰槽）**：紧跟可数名词或颜色/大小形容词前、主层属于名词或介词而别名属于 `{number, size}`。例：`"for apples"` → `4`、`"tree apple"` → `3`、`"pig yellow duck"` → `size:big`。
1. **场景白名单内部消歧**：若某词在主层内部对应多个同义或同形词（如 `orange` 颜色 vs 水果、`water` 饮品 vs 地点），优先保留在当前 `vocabulary` 中出现的概念。
2. **位置句法约束**：
   - 在可数名词紧前方的 `for` / `to` / `tree` / `ate` / `fine`，当数量槽为空时优先视作数词 `four` / `two` / `three` / `eight` / `five`（如 `"for apples"` → `"four apples"`，`"to cats"` → `"two cats"`）。
   - 在 `coat` vs `cold` 冲突时：跟在 `I'm` / `You are` / `feel` 后时消歧为 `cold`，跟在 `a` / `wear` / `here's a` / `take this` 后时消歧为 `coat`。
   - 在 `soup` vs `soap` 冲突时：当前需求是 `hungry`/`cold` 时倾向 `soup`，需求是 `dirty` 时倾向 `soap`。
3. **N-best 交叉印证**：若第 1 候选含不可解释词（如 `"I want tree apples"`）而第 2 候选是 `"I want three apples"`，则第 2 候选在概念覆盖率上直接胜出。

---

## 九、数据格式（TypeScript 类型草案与语料格式）

> 以下为接口与数据结构草案，供 `.scratch/language-engine/` 实现时直接落地。

### 9.1 词库与语义概念类型

```ts
export type ConceptCategory =
  | 'color'
  | 'number'
  | 'quantifier'
  | 'size'
  | 'shape'
  | 'animal'
  | 'food'
  | 'clothing'
  | 'body'
  | 'toy_school'
  | 'home_item'
  | 'feeling'
  | 'weather_nature'
  | 'ability'
  | 'feature'
  | 'preposition'
  | 'polite';

export interface Concept {
  /** 全局唯一概念 ID，格式 "<category>:<slug>"，例如 "animal:cat"、"color:red" */
  id: string;
  category: ConceptCategory;
  /** 标准英文单数/原形（用于复述生成） */
  canonical: string;
  /** 复数形式；不可数或无复数概念可省略 */
  plural?: string;
  /** 是否不可数名词（影响复述时的 a/an 与量词选择） */
  uncountable?: boolean;
  /** 同义词或等价表达（含多词短语，小写去撇号） */
  synonyms: readonly string[];
  /** 常见 ASR 误识别词表（小写去撇号） */
  asrAliases: readonly string[];
  /** 语义标签，用于“帮帮忙”合适性匹配或“猜猜我是谁”特征过滤 */
  traits?: Readonly<Record<string, boolean | string>>;
}

export interface Lexicon {
  version: string;
  concepts: readonly Concept[];
}
```

### 9.2 场景语法与理解输出类型

```ts
export type GameType = 'lost_and_found' | 'magic_shop' | 'who_am_i' | 'lend_a_hand' | 'grand_quest';

export type IntentId =
  | 'describe'
  | 'refine'
  | 'exclude'
  | 'request'
  | 'modify_request'
  | 'cancel_request'
  | 'ask_yes_no'
  | 'guess'
  | 'offer'
  | 'ask_need'
  | 'greet'
  | 'bye'
  | 'thank'
  | 'affirm'
  | 'deny'
  | 'repeat'
  | 'help'
  | 'self_correct';

export interface SlotSpec {
  name: string;
  allowedCategories: readonly ConceptCategory[];
  required: boolean;
  multiple?: boolean;
}

export interface IntentSpec {
  id: IntentId;
  slots: readonly SlotSpec[];
  /** 触发加分的句式前缀/关键词线索（已归一化） */
  cuePhrases: readonly string[];
  /** 允许只靠词槽 + 场景先验无需固定句式识别 */
  allowBareSlots: boolean;
}

export interface AppropriatenessRule {
  need: string;
  /** 满足需求的属性键，例如 "warmth" */
  requiredTrait: string;
  /** 触发特定搞笑误会的物品属性（可选，未列出的非满足物品走通用误会模板） */
  funnyTraps?: Readonly<Record<string, string>>;
}

export interface SceneGrammar {
  sceneId: string;
  gameType: GameType;
  /** 当前轮主要期望的业务意图（优先级依次递减） */
  expectedIntents: readonly IntentId[];
  /** 当前委托可能用到的概念 ID 白名单（用于 ASR hints 与上下文消歧加权） */
  vocabulary: readonly string[];
  /** 场景内具体候选实体（如失物招领的 4 只宠物、猜猜我是谁的隐藏生物集合） */
  candidates?: readonly Record<string, unknown>[];
  /** “帮帮忙”适用的需求×属性匹配规则 */
  appropriateness?: readonly AppropriatenessRule[];
  /** 三级提示阶梯 */
  hints: HintLadder;
}

export type UnderstandingResult = 'understood' | 'partial' | 'unknown' | 'silence';

export interface Understanding {
  result: UnderstandingResult;
  /** 选中的最佳原始识别文本 */
  heard: string;
  intent?: IntentId;
  /** 归一化与绑定后的结构化词槽 */
  slots: Readonly<Record<string, unknown>>;
  /** 半懂时缺失的必需词槽列表 */
  missingSlots?: readonly string[];
  /** 没听懂时的细分原因 */
  unknownReason?: 'non_english' | 'out_of_scope' | 'low_confidence';
  /** 未能归类到概念的有效 token，供日志和语料扩充 */
  unknownTokens: readonly string[];
  /** 是否使用了当前委托未在提示示范里出现过的新词槽搭配 */
  novelCombination?: boolean;
}
```

### 9.3 语料文件格式（`corpus/<小游戏类型>.jsonl`）

每行一条 JSON，供 Vitest 语料回归测试读取：

```json
{"scene":"lost_and_found_01","heard":["a small red cat with a hat","a small red cut with a hot"],"expect":{"result":"understood","intent":"describe","slots":{"size":"size:small","color":"color:red","entity":"animal:cat","accessories":["clothing:hat"]}}}
{"scene":"lost_and_found_01","heard":["red"],"expect":{"result":"partial","intent":"describe","slots":{"color":"color:red"},"missingSlots":["entity"]}}
{"scene":"magic_shop_01","heard":["tree apple please"],"expect":{"result":"understood","intent":"request","slots":{"items":[{"item":"food:apple","quantity":3}]}}}
{"scene":"who_am_i_01","heard":["is it fly"],"expect":{"result":"understood","intent":"ask_yes_no","slots":{"ability":"ability:fly"}}}
{"scene":"lend_a_hand_01","heard":["我不知道"],"expect":{"result":"unknown","unknownReason":"non_english"}}
```

---

## 十、质量门槛（Quality Gates）

1. **语料回归测试门禁**：所有已入库 `.jsonl` 语料在 Vitest 中必须 **100% 通过**；修改词库或场景语法后若破坏已有语料，测试立即失败。
2. **新增委托准入标准**：每新增 1 个委托（或 1 组场景语法），必须同步提交 **至少 40 条语料**，其中：
   - ≥ 25 条为应判 `understood` 的多样说法（必须包含中式语序、裸词组、完整句、带常见 ASR 误识别文本的 N-best 样本）；
   - ≥ 10 条为应判 `partial` 或 `unknown` 的反例（包含缺关键槽、非英语、无关话题）；
   - ≥ 5 条为跨委托/通用意图或否定/自纠样本。
3. **真实儿童语料准确率指标**：在阶段 1 真人扮演试玩收集到的真实儿童话语（含大人转写与阶段 2 实机语音 N-best）上，目标端到端理解准确率初定为 **≥ 85%**（允许经过追问 1 次后完成）；具体阈值将在阶段 2 实机验证后校准。
