# Justalk 项目全面审计与开发交接文档（HANDOFF）

## 最新接续状态（2026-10-29，以本节为准）

- **最新公网部署**：开发者已确认公网可访问的 iPad 真机测试版。已发布到 https://maxiusi3.github.io/justalk-ipad-test/ ，独立产物仓库 `maxiusi3/justalk-ipad-test`，提交 `1ad9d20`；Pages 构建完成且强制 HTTPS。旧的同名 `JusTalk` Next.js 仓库未修改。当前开发仓库的原有和本轮修改仍未暂存、未提交，勿把开发仓库推到产物仓库。
- **部署范围**：`npm run build:ipad` 只发布游戏入口、12 张清单素材及元文件，约 2 MiB；源码、原图、内部文档不推送。普通 `build` 仍保留本地双入口，但也不再复制原图。旧 `spike/` 会保存测试者和识别文字，尚无家长同意入口，本次不公开。页面新增公网测试提示与托管日志说明，没有新增数据收集。
- **部署验收**：类型、186 项单元测试（另有 3 TODO）、9 项 CLI、1 项发布包回归、32 项浏览器测试及构建通过。线上首次 12 张图仅 2 张在浏览器开局时成功响应；只加请求诊断后第二次完整冒烟通过，12 张图均在约 0.7–1.7 秒完成，无页面异常；未修改游戏超时或放宽断言。首次波动根因不能唯一确定，大陆直连与真实 iPad 仍待验收。网址、更新方式、命令与证据见 `DEPLOYMENT.md`、`.scratch/ipad-deployment/verification.md`。
- **最新安排**：开发者明确词稿先跳过、事后人工处理。无需继续生成或等待 Agent 词稿；不依赖词稿的技术准备已完成。人工入口 `.scratch/songs/manual-song-pack.json`，字段说明 `.scratch/songs/manual-handoff.md`，只读检查 `npm run content:check`（Node.js 22.18+）；空模板检查失败是预期行为。
- **本轮内容技术准备**：`src/content/manual-song-pack.ts` 校验六份内容；`src/content/expansion.ts` 返回六种防御塔、九种僵尸及扩充后的五个关卡，不修改输入。纯模拟验证 6/8/10 秒跟读间隔下五个关卡全命中胜利、六种克制均实际使用及沉默不可胜利。测试输入未进入生产包，扩充模块尚未由游戏导入。
- **本轮最终检查**：类型检查通过；单元测试 **18 个文件、186 通过、3 TODO**；CLI 测试 **9 通过**；双入口构建通过；浏览器全量复跑 **32 通过**；`git diff --check` 通过。首轮浏览器 30 通过、2 失败，期间有 962 秒休眠；专项与全量复跑未复现，首次模块加载失败根因未确定。详细记录见 `.scratch/content-expansion/verification.md`。Phaser 大包警告、iPad 真实语音及麦克风状态仍待验收。
- **此前几何绘制**：小船、绵羊、石桥防御塔和水手、飞蛾、石像特殊僵尸的几何轮廓已通过浏览器展板验收，血条不遮住装饰；本轮已补独立数据配置，但尚未在游戏启用，不代表正式美术完成。见 `.scratch/production-assets/geometry-expansion.md`。
- **此前语音修复**：`recognizeOnce` 正常结束、离场与超时都会清空事件回调和定时器；已排队的迟到事件不再通知旧画面或修改返回值。`stop()` / `abort()` 抛异常不再阻止本次等待结束。未改判定、未新增存储或上传，见 `.scratch/speech-lifecycle/verification.md`。
- **实际内容接入待人工词稿**：`catalog.ts`、`types.ts`、`levels.ts` 未改变，运行时仍为原有三首草稿，三个正式扩充验收仍为 TODO。词稿字段、校验器与扩充配置已独立实现；人工填写并确认使用依据后，再接入并验收真实歌句排版、语音、节奏和五个关卡流程。
- **此前素材修复**：素材悬挂请求测试发现 Phaser 图片文件的默认 `timeout: 0` 会覆盖全局 4 秒设置，旧配置没有实际限制等待。`src/game/art.ts` 已逐张显式传递超时；测试确认每个地址最多请求两次，超时后防御塔与僵尸可正常使用几何回退。
- 此前已核对旧版书目并修正 `docs/compliance.md` 第六节的绝对公版结论，不含词稿的研究保留在 `.scratch/songs/source-review.md`；不是当前内容交付。素材验收见 `.scratch/production-assets/verification-2026-10-28.md`。
- 基线已存在：`60f2f4c chore: baseline from handoff`。本轮在 `codex/resume-v1` 分支继续；后续修改未提交。
- Phaser 3.90.0 已安装；`src/game/scenes/level.ts`、`src/game/main.ts`、根 `index.html` 及多页面构建已补齐。
- `src/game/boot.ts` 在加载游戏前处理家长同意与微信引导；`src/privacy/consent.ts` 负责版本化同意。
- 可用 `npm run dev`，在家长入口选择不开麦试玩；键盘 1–4 和底部触屏按钮都走同一个输入接口。
- 五个关卡已通过桌面浏览器假输入的三星结算、重进、纠正、失败与退出测试。真实语音、节奏、iPad 性能未验收。
- 修复朗读中止后的等待残留、能量图形更新、本机进度校验；2 星阈值由 0.5 提高为 0.6。
- 录屏接续已落地：`src/recording/` 提供有界采集与片段生命周期；`src/game/recording-ui.ts` 接入家长确认、预览、分享和下载。默认显示系统录屏引导；开发地址 `?input=keys&record=local` 可测试画面与游戏音效的实验入口，不开启麦克风。
- 实验录屏每次需家长单独同意；语音跟读下另行勾选才采集麦克风。片段上限为 10 秒 / 16 MiB，只在当前关卡及结算页内存中保留，不上传、不自动保存；取消、超时、后台和离场会释放采集轨道。隐私同意版本已升为 2。
- 本机统计已接入：`?input=keys&metrics=local` 在家长须知底部提供单独同意，结算可验证后查看、导出 JSON 或撤回。`src/metrics/local-metrics.ts` 只保留六类有界计数，`src/game/metrics.ts` / `metrics-ui.ts` 负责观察点与页面生命周期；没有远程接口。假输入/全部解锁明确标为测试数据，不推断独立玩家数、实际保存或发布；离开页面（含返回缓存）清空同意与计数。
- 游戏音效已接入：`src/audio/game-audio.ts` 独立合成六种短音效，标题点击解锁，语音示范/监听期间静音，暂停/退出停止声源。录屏输出可将游戏音效与另行授权的麦克风合为一条音轨；零音量恒定信号仅在录制期间维持静音帧，避免音频时间缺口。Phaser 自带音频关闭，避免重复音频上下文。
- 浏览器测试改用独立的 `https://localhost:5174`，不复用已有 5173 开发服务，避免热更新时间戳与测试直接导入导致双游戏实例。
- 正式美术已接入现有单位：用户提供的六张原图归档在 `public/art/source/`，本地 Pillow 派生伙伴、水晶、三座防御塔、六种僵尸的透明 PNG 和三路背景 WebP。素材清单在 `src/art/manifest.ts`，关卡加载失败会保留几何图形回退；单张超时 4 秒、一次重试。来源、尺寸、校验值和派生方式见 `.scratch/production-assets/runtime-assets.md`。内置透明抠图仍返回 HTTP 404，本次没有产生新的 AI 图片。
- 2026-10-28 已人工复核关卡、纠正和中局截图：三路背景与横道对齐，水晶左缘约 27 像素，伙伴不遮挡歌句，防御塔与僵尸缩放可辨，受损血条按比例缩短。此次只记录验收，未改布局或代码。
- 美术接入完成时的全量检查：类型检查通过；单元测试 **15 个文件、148 通过、3 TODO**；双入口构建通过（Phaser 包体积警告仍在）；浏览器测试 **26 通过**；`git diff --check` 通过。新增 4 项浏览器测试覆盖全部素材加载、单类失败、全部失败和重进复用。音效、混音与约 9.98 秒真实音轨证据见 `.scratch/game-audio/verification.md`；此前统计、录屏与关卡验证分别见 `.scratch/anonymous-metrics/verification.md`、`.scratch/recording-share/verification.md`、`.scratch/playable-level/verification.md`。
- **六首儿歌任务未完成**：旧的限制记录保留在 `.scratch/songs/notes.md`；最新分工以人工处理词稿为准。技术准备的通过结果不能关闭三个正式内容 TODO，详见 `.scratch/songs/plan.md`。
- **录屏仅实验验证通过**：桌面 Chrome 已验证真实 Canvas 编码回放、游戏音效录入、合成信号代替麦克风的混音、下载触发和模拟分享取消。TTS 不能直接混入片段；真实麦克风、iPad Safari 边识别边录屏、正式演唱/伴奏与原生分享仍未验收。完整功能状态见 `.scratch/recording-share/issue.md`。
- **第一版仍未完成**：现有单位已有本地裁切素材，但正式演唱/伴奏、新增三种防御塔与对应特殊僵尸的实际游戏接入、匿名排行榜、远程统计尚未完成；素材商用条款、iPad 显示与完整录屏待验收。已拆分到 `.scratch/sing-zombies-v1/issue.md` 对应的独立 issue，不再让词稿阻塞独立验收工作。
- 运行、测试和边界见 `README.md`。公开发布前还需要词稿/素材权利、运营主体与隐私联系方式、真机验证、托管及名称决策。

后文是接续前的历史审计快照，不应继续把“未初始化 Git / 未安装 Phaser / 缺少关卡场景”当作当前状态。

---

> **审计与交接日期**：2026-10-25
> **目标读者**：接手本项目的 AI Coding Agent（Claude Code / Codex / Antigravity 等）及项目开发者。
> **一句话现状**：产品设计、架构决策、技术验证页（`spike/`）、纯逻辑核心层（`judge`、`level`、`content`、`speech`、`audio` 共 **74 条单元测试 100% 通过**）均已完成且代码质量极高；前任 Agent 在开发 `.scratch/playable-level/`（用键盘和语音可玩的 Phaser 关卡）时，因**第三方 API 路由配额与连接故障（402/429/ECONNREFUSED）**中断在**画面层（`src/game/`）写到一半、且 `phaser` 尚未装入 `package.json`** 的精确时刻。

---

## 一、核心原则（接手 Agent 必读铁律）

1. **纯 AI 驱动，只按阶段和依赖排序，绝不按时间/工期规划**：
   - 开发者完全依靠 AI 写代码，没有传统工期约束。**切勿在计划中估算"几周/几个月"，也切勿以"时间不够"为由砍功能**。只在存在产品焦点、技术风险或真实外部行政等待（如 ICP 备案、App Store 审核）时提出取舍。
2. **严格遵守领域词汇表 [`GLOSSARY.md`](./GLOSSARY.md)**：
   - 写代码标识符、UI 文案、注释、文档和 Issue 时，必须使用标准术语：**用会**（不用"学会/背会"）、**表演学英语**、**玩家**（不用"学生/小朋友"）、**家长**、**伙伴**、**节点**、**关卡**、**小游戏类型**、**歌句**、**跟读**、**指令**、**判定**（命中 `hit` / 部分命中 `partial` / 说错 `miss` / 沉默 `silence`）、**纠正**、**发音评分**、**唱儿歌打僵尸**、**儿歌**、**能量**、**防御塔**、**僵尸**、**特殊僵尸**、**水晶**、**星级**、**装扮**。
3. **先读设计，先建 Issue，逻辑与画面解耦**：
   - 产品全貌见 [`docs/product.md`](./docs/product.md)，技术架构见 [`docs/architecture.md`](./docs/architecture.md)，本地 Issue 规范见 [`docs/agents/issue-tracker.md`](./docs/agents/issue-tracker.md)（存放于 `.scratch/<feature>/issue.md`）。
   - 游戏规则一律放在不依赖 Phaser 和浏览器的纯 TypeScript 模块（`src/judge/`、`src/level/`）中并用 Vitest 测试；Phaser 场景只负责渲染画面与转发输入。
4. **国内网络环境提醒**：
   - 安装 npm 包时默认官方源可能超时，建议使用 `--registry=https://registry.npmmirror.com`。

---

## 二、中断原因溯源与精确断点诊断

通过对本地仓库与 `~/.claude/projects/-Users-eat-Documents-eatpotato-justalk/` 下 4 个历史会话日志的完整取证，还原时间线如下：

1. **2026-10-19 至 10-20 上午**：完成深度的产品设计访谈（grilling），确立"用会 vs 表演学英语"主张、阶段 0–4 路线，写出 `CLAUDE.md`、`GLOSSARY.md`、`docs/product.md`、`docs/architecture.md`、`docs/adr/0001`、`docs/adr/0002` 及 `.scratch/` 下的初始 Issue。
2. **2026-10-20 10:24–12:05**：完成 [`src/judge/judge.ts`](./src/judge/judge.ts)（判定模块）、[`src/speech/browser-recognition.ts`](./src/speech/browser-recognition.ts)（Web Speech API 封装）及 [`spike/`](./spike/main.ts)（iPad Safari 语音、伴奏、录屏实测页），打包验证通过。
3. **2026-10-20 12:10–13:14（中断发生段）**：由于开发者当时手边没有 iPad，要求先推进不依赖真机的可玩关卡（[`.scratch/playable-level/issue.md`](./.scratch/playable-level/issue.md)）。
   - 前任 Agent 尝试执行 `npm install phaser@3.90.0 --save-exact --registry=https://registry.npmmirror.com`，但当时 Claude Code 的 auto-mode 权限分类器服务报错（`agentrouter ... temporarily unavailable`），导致 **Bash 命令被拦截，`phaser` 未能安装进 `node_modules`**。
   - 前任 Agent 随后绕开 Bash，直接用文件写入工具高质量写完了：
     - 内容数据与校验测试：`src/content/types.ts`、`src/content/catalog.ts`、`src/content/levels.ts`、`src/content/content.test.ts`
     - 关卡模拟与平衡性测试：`src/level/sim.ts`、`src/level/sim.test.ts`、`src/level/balance.test.ts`
     - 语音输入接口与键盘假输入：`src/speech/speech-input.ts`、`src/speech/keyboard-input.ts`、`src/speech/keyboard-input.test.ts`、`src/speech/browser-input.ts`
     - 朗读模块：`src/audio/tts.ts`
     - 画面公共层与前 3 个场景：`src/game/ui.ts`、`src/game/looks.ts`、`src/game/services.ts`、`src/game/progress.ts`、`src/game/scenes/title.ts`、`src/game/scenes/level-select.ts`、`src/game/scenes/result.ts`
   - **2026-10-20 13:14:51**：写完 `result.ts` 后，正准备写核心的 **`src/game/scenes/level.ts`（关卡主场景）** 和游戏入口 **`index.html` + `src/game/main.ts`** 时，遭遇 `API Error: 402 Quota service is temporarily unavailable`；后续在 10-21 和 10-24 多次尝试恢复均因代理路由 400/403/429 错误未能执行任何操作。

---

## 三、当前代码库逐模块审计结果

### 3.1 自动化检查现状（2026-10-25 实测）

| 检查项 | 命令 | 当前结果 | 原因说明 |
|---|---|---|---|
| **单元测试** | `npx vitest run` | ✅ **5 个测试文件、74 条测试全部通过**（耗时 ~1s） | 核心逻辑、词对齐、关卡模拟、数值平衡、键盘输入全部完备且无 Bug |
| **生产打包** | `npx vite build` | ⚠️ **通过，但仅打包了 `spike/index.html`** | `vite.config.ts` 的 `rollupOptions.input` 目前只配置了 `spike` |
| **类型检查** | `npx tsc` | ❌ **报 11 个错误（全在 `src/game/`）** | 唯一原因是 `phaser` 尚未安装（`Cannot find module 'phaser'`） |
| **Git 仓库** | `git status` | ⚠️ **尚未初始化 Git（无 `.git` 目录）** | 建议接手后立即 `git init` 并做首次提交，保护已有成果 |

### 3.2 代码文件清单与完成度

| 模块路径 | 行数 | 状态 | 审计评价 |
|---|---|---|---|
| [`src/judge/judge.ts`](./src/judge/judge.ts) + [`judge.test.ts`](./src/judge/judge.test.ts) | 144 + 84 | ✅ 100% 完成 | LCS 顺序词对齐、大小写/撇号归一化、0–20 基数词与 1st–10th 序数词转换、≥4 字母单词编辑距离 1 容错（`pumpkin`/`pumpkins`）、`aliases` 误识别词表、多候选最佳匹配。13 条测试全过。 |
| [`src/level/sim.ts`](./src/level/sim.ts) + [`sim.test.ts`](./src/level/sim.test.ts) + [`balance.test.ts`](./src/level/balance.test.ts) | 349 + 254 + 32 | ✅ 100% 完成 | 纯状态机，含固定步长上限 `MAX_STEP = 1/30`、精确刷怪、智能防御塔自动选路（优先放有 `weakTo` 特殊僵尸的路线，再放能打中僵尸的路线、塔少的路线）、智能切歌（场上出现特殊僵尸且该路无克制塔时自动切换到克制它的儿歌 `counterSong`）、说错扣血、连续 3 次说错暂停进入 `correcting`（最多尝试 3 次防卡死）、星级计算。32 条测试全过。 |
| [`src/content/types.ts`](./src/content/types.ts), [`catalog.ts`](./src/content/catalog.ts), [`levels.ts`](./src/content/levels.ts), [`content.test.ts`](./src/content/content.test.ts) | 56 + 51 + 101 + 63 | ✅ 草稿完成（3 首歌、5 关） | 已含 3 种防御塔（`star`/`pumpkin`/`animal`）、6 种僵尸（含 3 种特殊僵尸 `ghost`/`witch`/`scarecrow`）、3 首儿歌（`twinkle`/`pumpkins`/`farm`）及 5 个关卡配置。24 条数据与可克制性校验测试全过。（注：第一版最终需要 6 首儿歌，见 `.scratch/songs/`）。 |
| [`src/speech/speech-input.ts`](./src/speech/speech-input.ts), [`browser-recognition.ts`](./src/speech/browser-recognition.ts), [`browser-input.ts`](./src/speech/browser-input.ts), [`keyboard-input.ts`](./src/speech/keyboard-input.ts) + [`test`](./src/speech/keyboard-input.test.ts) | 315 合计 | ✅ 100% 完成 | 完美实现了 ADR-0002 的语音输入隔离层。按键 `1`/`2`/`3`/`4` 或触屏调用 `press()` 分别产出 `hit`/`partial`/`miss`/`silence`，支持 `AbortSignal`。 |
| [`src/audio/tts.ts`](./src/audio/tts.ts) | 33 | ✅ 100% 完成 | 封装 `speechSynthesis`，含 iOS `onend` 不触发时的超时兜底。 |
| [`spike/`](./spike/main.ts)（`index.html`, `main.ts`, `backing.ts`, `recorder.ts`, `stage.ts`, `lines.ts`） | 1,004 合计 | ✅ 100% 完成 | 独立技术验证页，含 Web Audio 合成伴奏（三档音量）、TTS 示范、语音识别计时、人工标注对比、Canvas+WebAudio+Mic 混流 10 秒录屏与 `navigator.share`、一键导出 Markdown 汇总。 |
| [`src/game/ui.ts`](./src/game/ui.ts), [`looks.ts`](./src/game/looks.ts), [`services.ts`](./src/game/services.ts), [`progress.ts`](./src/game/progress.ts) | 190 合计 | ✅ 100% 完成 | 1024×768 横屏布局、按钮与文字辅助函数、几何图形占位渲染（星星塔/南瓜炮/动物助手 + 6 种颜色僵尸与血条 + 特殊僵尸名字标签）、`?input=keys` 与 `?unlock=all` 参数解析、`localStorage` 星级存储。 |
| [`src/game/scenes/title.ts`](./src/game/scenes/title.ts), [`level-select.ts`](./src/game/scenes/level-select.ts), [`result.ts`](./src/game/scenes/result.ts) | 100 合计 | ✅ 100% 完成 | `'title'`、`'levels'`、`'result'` 三个 Phaser 场景已写好，且互相之间全部约定跳转到场景 key `'level'`（传参 `{ levelId: number }`）及 `'result'`（传参 `ResultData: { levelId, won, stars }`）。 |
| **`src/game/scenes/level.ts`** | — | ❌ **缺失（断点）** | 关卡游玩主场景（连接 `LevelSim`、`looks`、`speechInput`、`speak`、`saveStars`）。 |
| **`src/game/main.ts` + 根 `index.html`** | — | ❌ **缺失（断点）** | 创建 `new Phaser.Game(...)` 注册 4 个场景的入口文件，以及更新 `vite.config.ts` 的多页面打包输入。 |

---

## 四、本次审计新增补充的文档体系（市场、合规、教学、试玩、语音调研）

本次审计已将项目此前缺失的**市场层面、法律合规层面、教学设计与用户试玩层面**以及**被中断子 Agent 丢失的技术调研**全部补齐，存放于 `docs/` 下：

1. **市场与商业化（`docs/market/`）**：
   - [`docs/market/market-research.md`](./docs/market/market-research.md)：中国少儿英语启蒙市场规模、"双减"与 2022 新课标背景、玩家（5–12 岁，重点 5–9 岁）与家长双画像、海外市场参考、SWOT 分析。
   - [`docs/market/competitors.md`](./docs/market/competitors.md)：深度对比叽里呱啦、斑马 App、洪恩英语、少儿趣配音、Buddy.ai、Speakia、Studycat、Lingokids、多邻国，验证了"语音即控制器 + 买断制（¥68）"的差异化优势与云端评测成本账本。
   - [`docs/market/go-to-market.md`](./docs/market/go-to-market.md)：对外传播口号、分阶段进入策略、种子家庭分 3 批滚雪球 SOP、微信 → Safari 防流失设计、录屏二维码回流病毒环、7 步转化漏斗埋点、万圣节/圣诞节主题应对方案。
2. **合规、版权与商标风险（必读）**：
   - [`docs/compliance.md`](./docs/compliance.md)：识别出 **3 个关键风险**并给出解决方案：
     1. **"Justalk" 名称冲突**：与宁波菊风旗下知名视频通话品牌 **JusTalk / JusTalk Kids** 重名，建议在公开推广前换名；
     2. **中国区 App Store 游戏版号红线**：阶段 3 含内购上架面临 ISBN 版号要求，提供了 4 条可行路径（含合规教育工具包装、外部激活码、先上海外区 App Store 等）；
     3. **儿歌版权核查**：确认前 5 首候选儿歌属公有领域，但 **《The Wheels on the Bus》**（Verna Hills 1937 年发表歌词，1990 年去世）歌词尚未进入公有领域，建议替换为 *Itsy Bitsy Spider* 或 *Head, Shoulders, Knees and Toes*。同时给出了符合《个人信息保护法》的第一版「家长同意页」必备清单。
3. **教学设计与试玩方案**：
   - [`docs/learning-design.md`](./docs/learning-design.md)：二语习得理论支撑、6 个代码级教学风险与调优建议（如第 1 关说错免扣血、2 星阈值从 0.5 提到 0.6、*Five Little Pumpkins* 改为伙伴与玩家角色对唱以缩短单句词数）、与 2022 新课标对标表。
   - [`docs/playtest-plan.md`](./docs/playtest-plan.md)：第 0–3 轮试玩路线图、儿童测试伦理与话术（"请小帮手保卫水晶"而非"考英语"）、现场观察记录表、家长 6 题微问卷。
4. **抢救恢复的技术调研（`docs/research/`）**：
   - [`docs/research/browser-speech-and-recording.md`](./docs/research/browser-speech-and-recording.md)：从中断子 Agent 日志中抢救出的 iPad Safari 离线 WASM 识别备选（vosk-browser、sherpa-onnx、whisper.cpp、transformers.js）与 Safari MediaRecorder 录屏调研（含一手来源链接）。
   - [`docs/research/speech-assessment.md`](./docs/research/speech-assessment.md)：阶段 2 云端发音评测候选方案（腾讯云智聆、科大讯飞、Speechace、Azure）对比表。

---

## 五、接手 Agent 的下一步行动指南（Step-by-Step）

接手本项目的 Agent 请按以下顺序无缝继续开发：

### 第一步：初始化 Git 并安装 Phaser
1. 在项目根目录初始化 Git 仓库并提交当前基线：
   ```bash
   git init && git add -A && git commit -m "chore: baseline before resuming playable-level"
   ```
2. 安装 Phaser 3（前任 Agent 选定版本为 `3.90.0`）：
   ```bash
   npm install phaser@3.90.0 --save-exact --registry=https://registry.npmmirror.com
   ```
3. 运行 `npx tsc`，确认现有 `src/game/` 下的 11 个类型错误全部消失。

### 第二步：收尾 `.scratch/playable-level/`（当前最高优先级代码任务）
根据 [`.scratch/playable-level/issue.md`](./.scratch/playable-level/issue.md) 的完成标准，只需补齐最后 3 个文件并更新构建配置：

1. **编写 `src/game/scenes/level.ts`（`LevelScene`，场景 key 为 `'level'`）**：
   - 在 `init(data: { levelId: number })` 中根据 `levelId` 从 `LEVELS` 找到关卡，创建 `new LevelSim(level, CATALOG)`。
   - **画面布局（1024×768）**：
     - 顶部状态栏：返回选关按钮、关卡标题、水晶剩余生命（`sim.lives` 颗心）、当前儿歌名称与能量条（`sim.energy / sim.rules.towerCost`）。
     - 中间战场（`level.lanes` 条横道，`level.slots` 个防御塔格，总长 `level.fieldLength`）：左侧画水晶，格子里用 [`drawTower()`](./src/game/looks.ts#L48) 画生成的防御塔，路上用 [`drawZombie()`](./src/game/looks.ts#L24) 和 [`setZombieHp()`](./src/game/looks.ts#L43) 画移动的僵尸；收到 `shot` 事件时画一条从防御塔飞向僵尸的子弹/闪光 tween。
     - 底部跟读区：显示伙伴头像/提示语、当前歌句 `sim.currentLine.text`（用 `displayWords` 切词，支持唱完后按 `matched` 高亮命中词）、当前回合状态提示（"伙伴示范中 👂" / "轮到你唱啦 🎤" / "慢速纠正中 💡"）。
     - **键盘/触屏调试按钮**：当 `inputMode === 'keys'`（或方便 iPad 无外接键盘测试）时，在画面底部额外放 4 个小按钮：「1 命中」「2 部分」「3 说错」「4 沉默」，点击直接调用 `(speechInput() as KeyboardSpeechInput).press(verdict)`。
   - **回合异步循环（Turn Loop）**：
     - 使用 `AbortController` 管理场景退出或关卡结束时的清理（在 `shutdown` 事件里 `abort()` 并调用 `stopSpeaking()`）。
     - 只要 `!sim.ended`：
       1. 取 `line = sim.currentLine.text`；若 `sim.phase === 'correcting'`，提示"跟我慢速唱一遍"，调用 `await speak(line, { rate: 0.65 })`，否则调用 `await speak(line, { rate: 0.85 })`。
       2. 示范结束后若 `!sim.ended`，状态切换为"请跟读"，调用 `const heard = await speechInput().listen(line, signal)`。
       3. 若 `heard.error` 存在，用 [`speechErrorHint(heard.error)`](./src/game/services.ts#L26) 在画面上提示家长。
       4. 调用 `const events = sim.judge(heard.verdict)` 处理判定结果、展示命中词高亮并播放对应反馈。
   - **帧更新 `update(_time: number, delta: number)`**：
     - 调用 `const events = sim.advance(delta / 1000)`，根据返回的 `SimEvent[]` 增删僵尸/防御塔视图、更新坐标与血条。
     - 当 `sim.ended` 为 `true` 时：中止正在进行的语音/TTS，若 `sim.phase === 'won'` 调用 [`saveStars(level.id, sim.stars)`](./src/game/progress.ts#L13)，短暂延迟后跳转到 `this.scene.start('result', { levelId: level.id, won: sim.phase === 'won', stars: sim.stars })`。

2. **编写 `src/game/main.ts` 与根目录 `index.html`**：
   - `index.html`：加载 `/src/game/main.ts`，设置全屏深色背景与移动端 `viewport`。
   - `src/game/main.ts`：配置 `new Phaser.Game({ type: Phaser.AUTO, width: W, height: H, backgroundColor: '#1e1633', scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }, scene: [TitleScene, LevelSelectScene, LevelScene, ResultScene] })`。
   - 更新 [`vite.config.ts`](./vite.config.ts)：将 `rollupOptions.input` 设为 `{ main: 'index.html', spike: 'spike/index.html' }`，并在 `package.json` 的 `scripts` 中增加 `"dev": "vite --open /?input=keys"`。

3. **验证完成标准**：
   - 运行 `npx tsc && npx vitest run && npx vite build`，确保全部零报错通过。

### 第三步：完成 `.scratch/songs/songs.md`（可由 Agent 直接完成）
- 按照 [`.scratch/songs/issue.md`](./.scratch/songs/issue.md) 和 [`docs/compliance.md`](./docs/compliance.md) 第六节的版权结论，编写 `.scratch/songs/songs.md`：
  - 将有版权隐患的 *The Wheels on the Bus* 替换为公有领域儿歌（推荐 *Itsy Bitsy Spider* 或 *Head, Shoulders, Knees and Toes*）；
  - 确定全部 6 首儿歌的歌句切分、对应的 6 种防御塔与特殊僵尸，并更新到 `src/content/catalog.ts` 与 `src/content/levels.ts`。

### 第四步：需要人类开发者配合的事项（`ready-for-human` / `needs-info`）
1. **[`.scratch/tech-spike/issue.md`](./.scratch/tech-spike/issue.md)（iPad 真机技术验证）**：
   - 开发者回家拿到 iPad 后，在电脑运行 `npm run spike`，用 iPad Safari 打开局域网 `https://<Mac-IP>:5173/spike/`，按 [`docs/playtest-plan.md`](./docs/playtest-plan.md) 让孩子试唱并测试 10 秒录屏，把导出的 Markdown 存为 `.scratch/tech-spike/results.md`。
2. **[`.scratch/hosting/issue.md`](./.scratch/hosting/issue.md)（网页托管与备案决策）**：
   - 决定是否立即启动国内域名购买与 ICP 备案，以及早期测试使用哪台临时 HTTPS 托管（如 Cloudflare Pages / Vercel / 香港轻量服务器）。
3. **产品名称确认**：
   - 参考 [`docs/compliance.md`](./docs/compliance.md) 第七节，决定是否更换暂定名 "Justalk" 以避开宁波菊风的 "JusTalk / JusTalk Kids" 商标。

---

## 六、当前 `.scratch/` Issue 状态一览

| Issue 目录 | 当前标签 | 状态说明 | 下一步执行者 |
|---|---|---|---|
| [`.scratch/playable-level/`](./.scratch/playable-level/issue.md) | `ready-for-agent` | **已完成 80%**（差 `phaser` 安装、`level.ts` 场景与入口 HTML） | **AI Agent（最高优先级）** |
| [`.scratch/songs/`](./.scratch/songs/issue.md) | `ready-for-agent` | 版权核查已在 `docs/compliance.md` 完成，待生成 `.scratch/songs/songs.md` 并扩充 `catalog.ts` 到 6 首歌 | **AI Agent** |
| [`.scratch/tech-spike/`](./.scratch/tech-spike/issue.md) | `ready-for-human` | `spike/` 验证页代码 100% 完成，等待开发者在 iPad Safari 真机上实测并导出 `results.md` | **人类开发者（需 iPad 真机）** |
| [`.scratch/hosting/`](./.scratch/hosting/issue.md) | `needs-info` | 等待开发者拍板域名与服务器方案 | **人类开发者决策** |
| [`.scratch/sing-zombies-v1/`](./.scratch/sing-zombies-v1/issue.md) | `needs-triage` | 第一版总追踪单，前两步已拆为 `playable-level`，待补齐正式美术音频、录屏分享、排行榜、埋点、家长同意页、微信引导页 | **AI Agent（待前序完成后拆分推进）** |
