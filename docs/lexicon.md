# 第一版词库规格（Lexicon Specification）

本文件列出《话芽镇》（Sproutalk）第一版标准词库，对标《义务教育英语课程标准（2022 年版）》预备级至二级，面向 6–10 岁玩家，覆盖四种小游戏类型与大委托的全部高频交际概念。术语遵循 [`GLOSSARY.md`](../GLOSSARY.md)，数据结构见 [`docs/scene-grammar.md`](./scene-grammar.md)。

> **规模统计**：本词库共收录 **403 个独立语义概念**（0–100 任意数词由基础数词组合得到），按 15 个章节、17 个细分类别组织；全部条目均附带同义词/变体、复数（若适用）及儿童发音/ASR 常见误识别映射。

---

## 1. 颜色（`color`，16 个概念）

| 概念 ID | 标准词 | 同义/修饰变体 | 常见 ASR 误识别 |
|---|---|---|---|
| `color:red` | `red` | `crimson`, `scarlet` | `read`, `rat`, `led`, `head`, `ride` |
| `color:blue` | `blue` | `navy` | `brew`, `glue`, `blew`, `blow`, `flu` |
| `color:yellow` | `yellow` | `golden` | `jello`, `hello`, `fellow`, `yell` |
| `color:green` | `green` | — | `grin`, `grain`, `clean`, `glean` |
| `color:white` | `white` | — | `wide`, `right`, `light`, `wait`, `why` |
| `color:black` | `black` | — | `back`, `block`, `bark`, `blank` |
| `color:orange` | `orange` | — | `arrange`, `oring` |
| `color:pink` | `pink` | — | `pick`, `pig`, `think`, `ping` |
| `color:purple` | `purple` | `violet` | `people`, `paper`, `pop` |
| `color:brown` | `brown` | — | `crown`, `drown`, `blown` |
| `color:gray` | `gray` | `grey`, `silver` | `great`, `grade`, `play` |
| `color:gold` | `gold` | `golden` | `cold`, `goat`, `hold` |
| `color:rainbow` | `rainbow` | `colorful`, `multi color` | `rain bow`, `rainy` |
| `color:light` | `light` | `bright`, `pale`（颜色前缀修饰） | `like`, `right`, `night` |
| `color:dark` | `dark` | `deep`（颜色前缀修饰） | `duck`, `dog`, `dock` |
| `color:spotted` | `spotted` | `colorful` | `sported`, `started` |

---

## 2. 数字与数量词（`number` & `quantifier`，37 个独立概念，支持 0–100 全数词）

> **说明**：`0`–`100` 的任意阿拉伯数字与英文拼写均由 `src/language/normalize.ts` 统一拆分为基础数词 token；下表列出 0–20、整十及百位基础数词概念（共 29 个），加上 8 个模糊数量/增减词槽（共 37 个概念）。

### 2.1 基础数词（`number`，29 个概念）
| 概念 ID | 标准词 | 变体/同义 | 常见 ASR 误识别 |
|---|---|---|---|
| `number:0` | `zero` | `0`, `none`, `nothing` | `hero` |
| `number:1` | `one` | `1`, `a`, `an`, `single` | `won`, `want`, `wan` |
| `number:2` | `two` | `2`, `a pair of`, `couple` | `to`, `too`, `do`, `tu` |
| `number:3` | `three` | `3` | `tree`, `free`, `siri`, `sree` |
| `number:4` | `four` | `4` | `for`, `ford`, `fall`, `fo` |
| `number:5` | `five` | `5` | `fine`, `fight`, `fife`, `wife` |
| `number:6` | `six` | `6` | `sex`, `sick`, `sicks`, `fix` |
| `number:7` | `seven` | `7` | `heaven`, `saven`, `sevin` |
| `number:8` | `eight` | `8` | `ate`, `eat`, `aid`, `age` |
| `number:9` | `nine` | `9` | `night`, `line`, `mine`, `nice` |
| `number:10` | `ten` | `10` | `tan`, `then`, `tin`, `pen` |
| `number:11` | `eleven` | `11` | `heaven`, `level` |
| `number:12` | `twelve` | `12`, `a dozen` | `twelf`, `trail` |
| `number:13` | `thirteen` | `13` | `thirty`, `certain` |
| `number:14` | `fourteen` | `14` | `forty`, `fighting` |
| `number:15` | `fifteen` | `15` | `fifty`, `lifting` |
| `number:16` | `sixteen` | `16` | `sixty`, `sick teen` |
| `number:17` | `seventeen` | `17` | `seventy`, `seven teen` |
| `number:18` | `eighteen` | `18` | `eighty`, `eating` |
| `number:19` | `nineteen` | `19` | `ninety`, `night teen` |
| `number:20` | `twenty` | `20` | `twenties`, `twenty one`（拆） |
| `number:30` | `thirty` | `30` | `thirsty`, `dirty`, `thirteen` |
| `number:40` | `forty` | `40` | `fourteen`, `party`, `faulty` |
| `number:50` | `fifty` | `50` | `fifteen`, `filthy` |
| `number:60` | `sixty` | `60` | `sixteen`, `six tea` |
| `number:70` | `seventy` | `70` | `seventeen`, `seven tea` |
| `number:80` | `eighty` | `80` | `eighteen`, `lady` |
| `number:90` | `ninety` | `90` | `nineteen`, `night tea` |
| `number:100` | `hundred` | `100`, `a hundred`, `one hundred` | `hungry`, `handled` |

### 2.2 模糊数量与增减词（`quantifier`，8 个概念）
| 概念 ID | 标准词 | 变体/同义 | 常见 ASR 误识别 |
|---|---|---|---|
| `quant:some` | `some` | `a few`, `several` | `sum`, `sun`, `same` |
| `quant:many` | `many` | `a lot of`, `lots of`, `much` | `money`, `mini` |
| `quant:more` | `more` | `extra` | `mall`, `moor` |
| `quant:another` | `another` | `one more` | `a mother`, `other` |
| `quant:less` | `less` | `fewer` | `let`, `rest` |
| `quant:only` | `only` | `just` | `lonely`, `early` |
| `quant:half` | `half` | `half of` | `have`, `off` |
| `quant:all` | `all` | `every`, `everything` | `old`, `or`, `owl` |

---

## 3. 大小、形状与外观修饰（`size` & `shape`，24 个概念）

| 概念 ID | 标准词 | 同义/比较级/变体 | 常见 ASR 误识别 |
|---|---|---|---|
| `size:big` | `big` | `large`, `giant`, `bigger` | `pig`, `dig`, `pick`, `bag` |
| `size:small` | `small` | `little`, `smaller` | `smell`, `smile`, `smart`, `mall` |
| `size:tiny` | `tiny` | `mini`, `super small` | `shiny`, `timer` |
| `size:huge` | `huge` | `super big`, `enormous` | `use`, `hug` |
| `size:tall` | `tall` | `high`, `taller` | `toy`, `call`, `tell`, `doll` |
| `size:short` | `short` | `shorter`, `low` | `shirt`, `shot`, `sort`, `shut` |
| `size:long` | `long` | `longer` | `wrong`, `lung`, `along`, `song` |
| `size:fat` | `fat` | `chubby`, `plump`, `thick` | `hat`, `flat`, `fast`, `cat` |
| `size:thin` | `thin` | `slim`, `skinny` | `sin`, `thing`, `tin` |
| `size:heavy` | `heavy` | — | `happy`, `have` |
| `size:light_weight` | `light` | `not heavy` | `like`, `right` |
| `shape:round` | `round` | `circle`, `circular` | `brown`, `around`, `loud` |
| `shape:square` | `square` | `boxy` | `scare`, `squirrel` |
| `shape:triangle` | `triangle` | — | `try angle` |
| `shape:star_shape` | `star` | `star shaped` | `stuck`, `start`, `car` |
| `shape:heart_shape` | `heart` | `heart shaped` | `hot`, `hat`, `hard` |
| `shape:oval` | `oval` | `egg shaped` | `over`, `open` |
| `shape:flat` | `flat` | — | `fat`, `flight` |
| `shape:fluffy` | `fluffy` | `furry`, `soft` | `funny`, `flower` |
| `shape:cute` | `cute` | `lovely`, `sweet`, `pretty` | `coat`, `cat`, `cut` |
| `shape:scary` | `scary` | `spooky`, `fierce` | `sky`, `carry`, `sorry` |
| `shape:funny` | `funny` | `silly` | `honey`, `sunny` |
| `shape:old` | `old` | `broken`, `ancient` | `all`, `hold`, `cold` |
| `shape:new` | `new` | `shiny`, `clean`, `fresh` | `knew`, `no`, `you` |

---

## 4. 动物与幻想生物（`animal`，46 个概念）

| 概念 ID | 标准词 | 复数 | 同义/变体 | 常见 ASR 误识别 |
|---|---|---|---|---|
| `animal:cat` | `cat` | `cats` | `kitty`, `kitten` | `cut`, `cap`, `kite`, `cart` |
| `animal:dog` | `dog` | `dogs` | `puppy`, `doggy`, `pup` | `duck`, `dark`, `dock`, `dig` |
| `animal:bird` | `bird` | `birds` | `birdie`, `chick` | `bed`, `bad`, `birth`, `board` |
| `animal:fish` | `fish` | `fish` | `goldfish`, `fishes` | `fist`, `fresh`, `dish`, `wish` |
| `animal:rabbit` | `rabbit` | `rabbits` | `bunny`, `bunnies` | `robot`, `habit`, `rapid` |
| `animal:duck` | `duck` | `ducks` | `duckling` | `dark`, `dog`, `luck`, `deck` |
| `animal:pig` | `pig` | `pigs` | `piggy`, `piglet` | `big`, `pick`, `peg` |
| `animal:cow` | `cow` | `cows` | `calf` | `car`, `how`, `call`, `now` |
| `animal:sheep` | `sheep` | `sheep` | `lamb` | `ship`, `cheap`, `sleep`, `sheet` |
| `animal:horse` | `horse` | `horses` | `pony` | `house`, `hose`, `force` |
| `animal:chicken` | `chicken` | `chickens` | `hen`, `rooster` | `kitchen`, `checking` |
| `animal:frog` | `frog` | `frogs` | `toad`, `froggy` | `fog`, `flag`, `flock`, `rock` |
| `animal:mouse` | `mouse` | `mice` | `rat`, `hamster` | `mouth`, `house`, `moss` |
| `animal:bear` | `bear` | `bears` | — | `pear`, `beer`, `hair`, `pair` |
| `animal:polar_bear` | `polar bear` | `polar bears` | `white bear` | `polar pear`, `power bear` |
| `animal:panda` | `panda` | `pandas` | `panda bear` | `panther`, `pandas` |
| `animal:monkey` | `monkey` | `monkeys` | `chimp` | `money`, `morning` |
| `animal:elephant` | `elephant` | `elephants` | — | `element`, `eleven` |
| `animal:lion` | `lion` | `lions` | — | `line`, `lying`, `iron` |
| `animal:tiger` | `tiger` | `tigers` | — | `tired`, `tie`, `tagger` |
| `animal:giraffe` | `giraffe` | `giraffes` | — | `graph`, `draft` |
| `animal:zebra` | `zebra` | `zebras` | — | `zipper`, `deborah` |
| `animal:fox` | `fox` | `foxes` | — | `box`, `folks`, `forks`, `socks` |
| `animal:wolf` | `wolf` | `wolves` | — | `wood`, `woof`, `off` |
| `animal:deer` | `deer` | `deer` | `fawn` | `dear`, `ear`, `beer` |
| `animal:owl` | `owl` | `owls` | — | `our`, `out`, `all`, `howl` |
| `animal:parrot` | `parrot` | `parrots` | — | `carrot`, `pirate`, `parent` |
| `animal:penguin` | `penguin` | `penguins` | — | `pen green`, `pancake` |
| `animal:turtle` | `turtle` | `turtles` | `tortoise` | `total`, `title`, `tunnel` |
| `animal:snake` | `snake` | `snakes` | — | `snack`, `shake`, `steak` |
| `animal:crocodile` | `crocodile` | `crocodiles` | `alligator`, `croc` | `clock dial` |
| `animal:whale` | `whale` | `whales` | — | `well`, `wheel`, `while`, `wall` |
| `animal:dolphin` | `dolphin` | `dolphins` | — | `doorbell`, `often` |
| `animal:shark` | `shark` | `sharks` | — | `shock`, `shirt`, `dark` |
| `animal:octopus` | `octopus` | `octopuses` | — | `october` |
| `animal:crab` | `crab` | `crabs` | — | `clap`, `club`, `grab` |
| `animal:bee` | `bee` | `bees` | `honeybee` | `be`, `pea`, `tea`, `see` |
| `animal:butterfly` | `butterfly` | `butterflies` | — | `butter fly`, `better fly` |
| `animal:ant` | `ant` | `ants` | — | `aunt`, `and`, `end` |
| `animal:spider` | `spider` | `spiders` | — | `cider`, `wider` |
| `animal:goat` | `goat` | `goats` | — | `coat`, `gold`, `got`, `boat` |
| `animal:squirrel` | `squirrel` | `squirrels` | — | `square`, `school` |
| `animal:hedgehog` | `hedgehog` | `hedgehogs` | — | `head hog` |
| `animal:bat` | `bat` | `bats` | — | `bad`, `bed`, `hat`, `cat` |
| `animal:dragon` | `dragon` | `dragons` | `little dragon` | `wagon`, `drawing` |
| `animal:unicorn` | `unicorn` | `unicorns` | — | `uniform`, `unique corn` |

---

## 5. 食物与饮料（`food`，46 个概念）

| 概念 ID | 标准词 | 复数/不可数 | 同义/变体 | 常见 ASR 误识别 |
|---|---|---|---|---|
| `food:apple` | `apple` | `apples` | — | `able`, `april`, `app`, `maple` |
| `food:banana` | `banana` | `bananas` | — | `bandana`, `bananas` |
| `food:orange_fruit` | `orange` | `oranges` | `tangerine` | `arrange`, `oring` |
| `food:pear` | `pear` | `pears` | — | `bear`, `pair`, `care`, `hair` |
| `food:peach` | `peach` | `peaches` | — | `beach`, `pitch`, `each`, `teach` |
| `food:grape` | `grape` | `grapes` | — | `great`, `grab`, `gray` |
| `food:strawberry` | `strawberry` | `strawberries` | `berry`, `berries` | `star berry`, `strong berry` |
| `food:watermelon` | `watermelon` | `watermelons` | `melon` | `water melon`, `water lemon` |
| `food:lemon` | `lemon` | `lemons` | — | `melon`, `lemonade` |
| `food:cherry` | `cherry` | `cherries` | — | `chair`, `cheery`, `sherry` |
| `food:pineapple` | `pineapple` | `pineapples` | — | `pine apple`, `fine apple` |
| `food:mango` | `mango` | `mangoes` | — | `man go`, `tango` |
| `food:carrot` | `carrot` | `carrots` | — | `parrot`, `current`, `carry` |
| `food:tomato` | `tomato` | `tomatoes` | — | `tomorrow`, `potato` |
| `food:potato` | `potato` | `potatoes` | — | `tomato` |
| `food:corn` | `corn` | 不可数 | `sweet corn` | `cone`, `coin`, `horn`, `born` |
| `food:mushroom` | `mushroom` | `mushrooms` | — | `much room`, `washroom` |
| `food:pumpkin` | `pumpkin` | `pumpkins` | — | `bumpkin`, `jumping` |
| `food:onion` | `onion` | `onions` | — | `union`, `anyone` |
| `food:pepper` | `pepper` | `peppers` | `chili` | `paper`, `purple`, `people` |
| `food:egg` | `egg` | `eggs` | — | `ache`, `age`, `beg`, `leg` |
| `food:bread` | `bread` | 不可数 | `toast`, `loaf` | `red`, `brad`, `bled`, `bed` |
| `food:cake` | `cake` | `cakes` | `cupcake` | `kick`, `cook`, `take`, `coke` |
| `food:cookie` | `cookie` | `cookies` | `biscuit` | `cooking`, `cuckoo` |
| `food:candy` | `candy` | `candies` | `sweet`, `lollipop` | `handy`, `sandy`, `can do` |
| `food:chocolate` | `chocolate` | 不可数 | `choco` | `chalk late`, `check late` |
| `food:ice_cream` | `ice cream` | 不可数 | `icecream` | `i scream`, `eyes cream` |
| `food:pizza` | `pizza` | `pizzas` | — | `peter`, `pieces`, `pea` |
| `food:burger` | `burger` | `burgers` | `hamburger` | `bigger`, `booger` |
| `food:sandwich` | `sandwich` | `sandwiches` | — | `sand witch`, `sun which` |
| `food:noodles` | `noodles` | 复数常用 | `noodle`, `pasta` | `new dolls`, `needles` |
| `food:rice` | `rice` | 不可数 | — | `lice`, `nice`, `ice`, `rise` |
| `food:soup` | `soup` | 不可数 | `hot soup` | `soap`, `super`, `suit` |
| `food:cheese` | `cheese` | 不可数 | — | `trees`, `cheers`, `please`, `keys` |
| `food:meat` | `meat` | 不可数 | `steak`, `chicken_meat` | `meet`, `eat`, `neat` |
| `food:hot_dog` | `hot dog` | `hot dogs` | `sausage` | `hat dog`, `hard dog` |
| `food:honey` | `honey` | 不可数 | — | `funny`, `sunny`, `money` |
| `food:jam` | `jam` | 不可数 | — | `jump`, `gem`, `ham` |
| `food:sugar` | `sugar` | 不可数 | — | `shaker`, `shoe girl` |
| `food:salt` | `salt` | 不可数 | — | `sort`, `soft`, `short` |
| `food:water` | `water` | 不可数 | `cold water`, `warm water` | `what`, `walter`, `order` |
| `food:milk` | `milk` | 不可数 | — | `meal`, `silk`, `mill`, `melt` |
| `food:juice` | `juice` | 不可数 | `apple juice`, `orange juice` | `use`, `choose`, `shoes` |
| `food:tea` | `tea` | 不可数 | `hot tea` | `t`, `tee`, `see`, `key` |
| `food:lemonade` | `lemonade` | 不可数 | — | `lemon aid`, `lemon ate` |
| `food:popcorn` | `popcorn` | 不可数 | — | `pop cone`, `park corn` |

---

## 6. 服饰与配件（`clothing`，24 个概念）

| 概念 ID | 标准词 | 复数/变体 | 常见 ASR 误识别 |
|---|---|---|---|
| `clothing:hat` | `hat` | `hats`, `cap` | `hot`, `had`, `hit`, `heart` |
| `clothing:crown` | `crown` | `crowns` | `brown`, `clown`, `cloud` |
| `clothing:glasses` | `glasses` | 复数常用, `sunglasses` | `grass`, `classes`, `glass`, `gloves` |
| `clothing:sunglasses` | `sunglasses` | 复数常用, `shades` | `sun glasses`, `sun grass` |
| `clothing:scarf` | `scarf` | `scarves`, `scarfs` | `staff`, `scar`, `cough`, `sky` |
| `clothing:coat` | `coat` | `coats`, `jacket` | `cold`, `goat`, `code`, `boat` |
| `clothing:sweater` | `sweater` | `sweaters`, `jumper` | `sweat`, `weather`, `sweet` |
| `clothing:shirt` | `shirt` | `shirts`, `t shirt`, `t-shirt` | `short`, `shut`, `sheet`, `skirt` |
| `clothing:dress` | `dress` | `dresses` | `desk`, `rest`, `press` |
| `clothing:skirt` | `skirt` | `skirts` | `shirt`, `scared`, `skate` |
| `clothing:pants` | `pants` | 复数常用, `trousers`, `jeans` | `pens`, `paints`, `hands` |
| `clothing:shorts` | `shorts` | 复数常用 | `shots`, `sorts`, `shirts` |
| `clothing:shoes` | `shoes` | 复数常用, `shoe`, `sneakers` | `choose`, `juice`, `shows` |
| `clothing:boots` | `boots` | 复数常用, `boot`, `rain boots` | `books`, `boats`, `puts` |
| `clothing:socks` | `socks` | 复数常用, `sock` | `fox`, `box`, `locks` |
| `clothing:gloves` | `gloves` | 复数常用, `glove`, `mittens` | `loves`, `glasses`, `clubs` |
| `clothing:raincoat` | `raincoat` | `raincoats` | `rain cold`, `rain goat` |
| `clothing:umbrella` | `umbrella` | `umbrellas` | `armchair`, `cinderella` |
| `clothing:bag` | `bag` | `bags`, `backpack`, `schoolbag` | `big`, `back`, `beg`, `bug` |
| `clothing:bell` | `bell` | `bells` | `ball`, `bear`, `belt` |
| `clothing:bow` | `bow` | `bows`, `ribbon` | `ball`, `boat`, `go` |
| `clothing:belt` | `belt` | `belts` | `bell`, `bed`, `built` |
| `clothing:mask` | `mask` | `masks` | `must`, `mark`, `mouse` |
| `clothing:watch` | `watch` | `watches` | `wash`, `what`, `witch` |

---

## 7. 身体部位（`body`，18 个概念）

| 概念 ID | 标准词 | 复数 | 变体 | 常见 ASR 误识别 |
|---|---|---|---|---|
| `body:head` | `head` | `heads` | — | `had`, `hat`, `red`, `hand` |
| `body:face` | `face` | `faces` | — | `fish`, `fast`, `phase` |
| `body:eye` | `eye` | `eyes` | — | `i`, `ice`, `hi`, `aye` |
| `body:ear` | `ear` | `ears` | — | `here`, `hear`, `year`, `air` |
| `body:nose` | `nose` | `noses` | — | `no`, `knows`, `north`, `noise` |
| `body:mouth` | `mouth` | `mouths` | — | `mouse`, `month`, `out` |
| `body:tooth` | `tooth` | `teeth` | — | `truth`, `two`, `tea` |
| `body:hair` | `hair` | 不可数 | `fur` | `here`, `bear`, `pear`, `air` |
| `body:hand` | `hand` | `hands` | — | `and`, `head`, `hen`, `sand` |
| `body:arm` | `arm` | `arms` | — | `am`, `are`, `um`, `harm` |
| `body:leg` | `leg` | `legs` | — | `egg`, `let`, `lake`, `lag` |
| `body:foot` | `foot` | `feet` | `paw`, `paws` | `food`, `full`, `put` |
| `body:finger` | `finger` | `fingers` | — | `figure`, `singer` |
| `body:toe` | `toe` | `toes` | — | `go`, `tall`, `toy`, `told` |
| `body:neck` | `neck` | `necks` | — | `next`, `net`, `nick` |
| `body:back` | `back` | `backs` | — | `bag`, `black`, `bark` |
| `body:tummy` | `tummy` | `tummies` | `belly`, `stomach` | `dummy`, `tommy` |
| `body:knee` | `knee` | `knees` | — | `need`, `me`, `near`, `key` |

---

## 8. 玩具与学习用品（`toy_school`，25 个概念）

| 概念 ID | 标准词 | 复数 | 变体 | 常见 ASR 误识别 |
|---|---|---|---|---|
| `toy:ball` | `ball` | `balls` | `football`, `basketball` | `bell`, `bowl`, `all`, `fall` |
| `toy:teddy_bear` | `teddy bear` | `teddy bears` | `teddy`, `plushie` | `today bear`, `tidy bear` |
| `toy:doll` | `doll` | `dolls` | — | `door`, `tall`, `dog`, `ball` |
| `toy:kite` | `kite` | `kites` | — | `cat`, `cut`, `kind`, `light` |
| `toy:robot` | `robot` | `robots` | — | `rabbit`, `row boat` |
| `toy:toy_car` | `toy car` | `toy cars` | `car` | `tall car`, `toy cat` |
| `toy:train` | `train` | `trains` | — | `rain`, `tree`, `chain` |
| `toy:plane` | `plane` | `planes` | `airplane` | `play`, `plan`, `pain` |
| `toy:bike` | `bike` | `bikes` | `bicycle` | `back`, `like`, `bite` |
| `toy:balloon` | `balloon` | `balloons` | — | `blue`, `baboon` |
| `toy:drum` | `drum` | `drums` | — | `jam`, `jump`, `dream` |
| `toy:blocks` | `blocks` | `blocks` | `block`, `lego` | `black`, `box`, `clocks` |
| `toy:puzzle` | `puzzle` | `puzzles` | — | `parcel`, `purple` |
| `toy:card` | `card` | `cards` | — | `car`, `cat`, `hard` |
| `toy:gift` | `gift` | `gifts` | `present` | `give`, `lift`, `get` |
| `school:book` | `book` | `books` | `storybook` | `boot`, `look`, `cook`, `back` |
| `school:pen` | `pen` | `pens` | — | `pan`, `ten`, `pain`, `pin` |
| `school:pencil` | `pencil` | `pencils` | — | `pen so`, `cancel` |
| `school:ruler` | `ruler` | `rulers` | — | `lure`, `roller` |
| `school:eraser` | `eraser` | `erasers` | `rubber` | `a razor`, `raiser` |
| `school:crayon` | `crayon` | `crayons` | — | `cry on`, `crown` |
| `school:paper` | `paper` | 不可数 | — | `pepper`, `purple`, `people` |
| `school:scissors` | `scissors` | 复数常用 | — | `sisters`, `see sirs` |
| `school:glue` | `glue` | 不可数 | — | `blue`, `grow`, `clue` |
| `school:paintbrush` | `paintbrush` | `paintbrushes` | `brush` | `paint blush`, `pain brush` |

---

## 9. 家居与日常物品（`home_item`，28 个概念）

| 概念 ID | 标准词 | 复数/不可数 | 变体 | 常见 ASR 误识别 |
|---|---|---|---|---|
| `item:blanket` | `blanket` | `blankets` | — | `black it`, `bracket` |
| `item:pillow` | `pillow` | `pillows` | — | `yellow`, `below`, `peel` |
| `item:bed` | `bed` | `beds` | — | `bad`, `bird`, `red`, `bet` |
| `item:chair` | `chair` | `chairs` | — | `cherry`, `hair`, `share`, `care` |
| `item:table` | `table` | `tables` | `desk` | `able`, `stable`, `label` |
| `item:lamp` | `lamp` | `lamps` | `light` | `lamb`, `limp`, `camp` |
| `item:flashlight` | `flashlight` | `flashlights` | `torch` | `fresh light`, `flash like` |
| `item:lantern` | `lantern` | `lanterns` | — | `london`, `ladder` |
| `item:candle` | `candle` | `candles` | — | `candy`, `handle`, `can do` |
| `item:fan` | `fan` | `fans` | — | `fun`, `fine`, `van`, `pan` |
| `item:towel` | `towel` | `towels` | — | `tower`, `tall`, `power` |
| `item:soap` | `soap` | 不可数 | — | `soup`, `so`, `hope`, `shop` |
| `item:toothbrush` | `toothbrush` | `toothbrushes` | — | `two brush`, `truth brush` |
| `item:comb` | `comb` | `combs` | — | `come`, `cold`, `home`, `cone` |
| `item:mirror` | `mirror` | `mirrors` | — | `miller`, `mere` |
| `item:key` | `key` | `keys` | — | `tea`, `he`, `keep`, `knee` |
| `item:door` | `door` | `doors` | — | `doll`, `dog`, `draw`, `more` |
| `item:window` | `window` | `windows` | — | `wind`, `winter` |
| `item:box` | `box` | `boxes` | `basket` | `fox`, `books`, `socks`, `boss` |
| `item:bottle` | `bottle` | `bottles` | — | `butter`, `bottom`, `battle` |
| `item:cup` | `cup` | `cups` | `mug`, `glass` | `cap`, `cut`, `come`, `up` |
| `item:bowl` | `bowl` | `bowls` | — | `ball`, `boat`, `bone`, `bow` |
| `item:spoon` | `spoon` | `spoons` | — | `moon`, `soon`, `spin` |
| `item:fork` | `fork` | `forks` | — | `fox`, `walk`, `fog`, `park` |
| `item:clock` | `clock` | `clocks` | `alarm clock` | `cloud`, `block`, `lock` |
| `item:bandage` | `bandage` | `bandages` | `band aid`, `plaster` | `band age`, `manage` |
| `item:medicine` | `medicine` | 不可数 | — | `madison`, `magic sun` |
| `item:broom` | `broom` | `brooms` | — | `blue`, `room`, `bloom` |

---

## 10. 感受、状态与需求（`feeling`，22 个概念）

| 概念 ID | 标准词 | 同义/变体 | 常见 ASR 误识别 |
|---|---|---|---|
| `feel:cold` | `cold` | `freezing`, `chilly` | `code`, `called`, `gold`, `coat`, `hold` |
| `feel:hot` | `hot` | `warm`, `boiling` | `hat`, `heart`, `hurt`, `not`, `hard` |
| `feel:hungry` | `hungry` | `starving` | `angry`, `hungary`, `ugly`, `hurry` |
| `feel:thirsty` | `thirsty` | `dry` | `thirty`, `first`, `dirty`, `thursday` |
| `feel:tired` | `tired` | `exhausted` | `tried`, `tied`, `tire` |
| `feel:sleepy` | `sleepy` | — | `slippy`, `sleep`, `sheep` |
| `feel:sad` | `sad` | `unhappy`, `crying` | `said`, `sit`, `sat`, `bad` |
| `feel:happy` | `happy` | `glad`, `cheerful`, `excited` | `heavy`, `hobby`, `apple` |
| `feel:angry` | `angry` | `mad`, `grumpy` | `hungry`, `agree`, `ugly` |
| `feel:scared` | `scared` | `afraid`, `frightened` | `skirt`, `scary`, `sky`, `shared` |
| `feel:sick` | `sick` | `ill`, `unwell` | `six`, `sit`, `seek`, `thick` |
| `feel:hurt` | `hurt` | `painful`, `ouch` | `hot`, `hat`, `heart`, `heard` |
| `feel:bored` | `bored` | — | `bird`, `boat`, `board`, `ball` |
| `feel:wet` | `wet` | `soaked` | `wait`, `white`, `what`, `red` |
| `feel:dirty` | `dirty` | `messy`, `muddy` | `thirty`, `thirsty`, `daddy` |
| `feel:dark_need` | `dark` | `cannot see` | `duck`, `dog`, `dock` |
| `feel:lost` | `lost` | `missing`, `cant find` | `last`, `lots`, `cost`, `rose` |
| `feel:full` | `full` | — | `fall`, `fool`, `four`, `foot` |
| `feel:warm` | `warm` | `cozy` | `worm`, `wall`, `room` |
| `feel:fine` | `fine` | `good`, `okay`, `great` | `five`, `find`, `line` |
| `feel:busy` | `busy` | — | `easy`, `dizzy` |
| `feel:worried` | `worried` | `nervous` | `watered`, `world` |

---

## 11. 天气与自然环境（`weather_nature`，24 个概念）

| 概念 ID | 标准词 | 同义/变体 | 常见 ASR 误识别 |
|---|---|---|---|
| `nature:sun` | `sun` | `sunny`, `sunshine` | `son`, `some`, `song`, `run` |
| `nature:rain` | `rain` | `rainy`, `raining` | `run`, `train`, `ring`, `lane` |
| `nature:snow` | `snow` | `snowy`, `snowing` | `slow`, `no`, `know`, `show` |
| `nature:wind` | `wind` | `windy` | `win`, `window`, `went`, `wing` |
| `nature:cloud` | `cloud` | `cloudy`, `clouds` | `crown`, `crowd`, `clock` |
| `nature:storm` | `storm` | `thunder`, `lightning` | `stone`, `store`, `star` |
| `nature:sky` | `sky` | `air` | `scarf`, `ski`, `guy` |
| `nature:water_place` | `water` | `river`, `lake`, `pond`, `sea`, `ocean` | `what`, `order` |
| `nature:tree` | `tree` | `trees`, `forest`, `woods` | `three`, `free`, `tea` |
| `nature:flower` | `flower` | `flowers` | `floor`, `fly`, `flour` |
| `nature:grass` | `grass` | `lawn` | `glass`, `glasses`, `class` |
| `nature:leaf` | `leaf` | `leaves` | `live`, `leave`, `left` |
| `nature:rock` | `rock` | `stone`, `stones` | `lock`, `clock`, `frog` |
| `nature:mud` | `mud` | — | `mad`, `made`, `mother` |
| `nature:ice` | `ice` | `icy` | `eyes`, `rice`, `nice`, `is` |
| `nature:fire` | `fire` | `flame` | `fly`, `five`, `far`, `tire` |
| `nature:moon` | `moon` | — | `soon`, `spoon`, `noon`, `move` |
| `nature:star` | `star` | `stars` | `stuck`, `start`, `car` |
| `nature:farm` | `farm` | `barn` | `arm`, `from`, `fun` |
| `nature:garden` | `garden` | `yard`, `park` | `guardian`, `got in` |
| `nature:bridge` | `bridge` | — | `fridge`, `rich`, `bread` |
| `nature:house` | `house` | `home` | `horse`, `mouse`, `how` |
| `nature:shop` | `shop` | `store`, `market` | `stop`, `sheep`, `soap` |
| `nature:cave` | `cave` | `hole` | `cake`, `gave`, `save` |

---

## 12. 能力与动作动词（`ability`，26 个概念）

| 概念 ID | 标准词 | 变体/相关词 | 常见 ASR 误识别 |
|---|---|---|---|
| `ability:fly` | `fly` | `flies`, `flying` | `fry`, `dry`, `cry`, `try`, `flag` |
| `ability:swim` | `swim` | `swims`, `swimming` | `sweet`, `swing`, `slim` |
| `ability:run` | `run` | `runs`, `running`, `fast` | `rain`, `one`, `sun`, `wrong` |
| `ability:jump` | `jump` | `jumps`, `hop`, `leap` | `jam`, `dump`, `pump`, `junk` |
| `ability:climb` | `climb` | `climbs`, `climb trees` | `crime`, `clown`, `time` |
| `ability:sing` | `sing` | `sings`, `singing` | `thing`, `thin`, `ring`, `see` |
| `ability:dance` | `dance` | `dances` | `dense`, `pants`, `chance` |
| `ability:talk` | `talk` | `speak`, `talks` | `take`, `walk`, `tall`, `dog` |
| `ability:walk` | `walk` | `walks` | `work`, `fork`, `wall`, `wake` |
| `ability:crawl` | `crawl` | `crawls` | `call`, `crow`, `claw` |
| `ability:sleep` | `sleep` | `sleeps`, `nap` | `sheep`, `slip`, `sweet` |
| `ability:eat` | `eat` | `eats`, `eating` | `it`, `eight`, `heat`, `meat` |
| `ability:drink` | `drink` | `drinks`, `drinking` | `think`, `bring`, `sink` |
| `ability:play` | `play` | `plays`, `playing` | `pray`, `gray`, `plate` |
| `ability:read` | `read` | `reads` | `red`, `lead`, `ride` |
| `ability:write` | `write` | `writes` | `right`, `white`, `ride`, `light` |
| `ability:draw` | `draw` | `draws`, `paint` | `door`, `drop`, `jaw` |
| `ability:cook` | `cook` | `cooks`, `bake` | `cake`, `look`, `book`, `cold` |
| `ability:wash` | `wash` | `clean` | `watch`, `wish`, `what` |
| `ability:help` | `help` | `helps` | `held`, `health`, `hell` |
| `ability:open` | `open` | `opens` | `often`, `oven` |
| `ability:close` | `close` | `shut` | `clothes`, `cross`, `claws` |
| `ability:push` | `push` | — | `put`, `bush`, `wash` |
| `ability:pull` | `pull` | — | `pool`, `poor`, `put`, `full` |
| `ability:hide` | `hide` | `hides`, `hiding` | `high`, `head`, `ride` |
| `ability:bite` | `bite` | `bites` | `bike`, `bright`, `buy`, `white` |

---

## 13. 生物与物品特征（`feature`，24 个概念）

| 概念 ID | 标准词 | 变体/搭配 | 常见 ASR 误识别 |
|---|---|---|---|
| `feat:wings` | `wings` | `wing` | `wins`, `winds`, `rings`, `things` |
| `feat:tail` | `tail` | `tails`, `long tail`, `short tail` | `tell`, `tall`, `sale`, `nail` |
| `feat:horns` | `horns` | `horn`, `antlers` | `corn`, `horses`, `homes` |
| `feat:spots` | `spots` | `spot`, `polka dots`, `dots` | `sports`, `stops`, `pots` |
| `feat:stripes` | `stripes` | `stripe`, `striped` | `straps`, `steps`, `trips` |
| `feat:fur` | `fur` | `furry`, `fluffy` | `for`, `four`, `far`, `her` |
| `feat:feathers` | `feathers` | `feather` | `fathers`, `weather`, `letters` |
| `feat:scales` | `scales` | `scale` | `skulls`, `sales`, `scares` |
| `feat:shell` | `shell` | `shells` | `shall`, `sell`, `share`, `bell` |
| `feat:beak` | `beak` | `bill` | `big`, `peak`, `pig`, `pick` |
| `feat:whiskers` | `whiskers` | `whisker` | `whispers`, `biscuits` |
| `feat:claws` | `claws` | `claw` | `close`, `cross`, `cows` |
| `feat:big_ears` | `big ears` | `long ears` | `pig ears`, `big years` |
| `feat:long_neck` | `long neck` | — | `long next`, `wrong neck` |
| `feat:long_nose` | `long nose` | `trunk` | `long no`, `wrong nose` |
| `feat:two_legs` | `two legs` | `2 legs` | `to legs`, `too eggs` |
| `feat:four_legs` | `four legs` | `4 legs` | `for legs`, `four eggs` |
| `feat:no_legs` | `no legs` | `zero legs` | `know legs`, `low legs` |
| `feat:magic` | `magic` | `magical`, `sparkly` | `music`, `match it` |
| `feat:shiny` | `shiny` | `bright`, `glowing` | `tiny`, `sunny`, `china` |
| `feat:soft` | `soft` | — | `sort`, `salt`, `short` |
| `feat:hard` | `hard` | `strong` | `hat`, `hot`, `heart` |
| `feat:sweet` | `sweet` | `yummy`, `delicious` | `swim`, `street`, `suit` |
| `feat:sour` | `sour` | — | `shower`, `our`, `power` |

---

## 14. 位置与属性介词（`preposition`，16 个概念）

| 概念 ID | 标准词 | 同义/变体 | 常见 ASR 误识别 |
|---|---|---|---|
| `prep:in` | `in` | `inside` | `inn`, `on`, `an`, `is` |
| `prep:on` | `on` | `on top of` | `in`, `an`, `one`, `own` |
| `prep:under` | `under` | `below`, `beneath` | `and a`, `wonder`, `order` |
| `prep:next_to` | `next to` | `beside`, `near`, `by` | `neck to`, `next two` |
| `prep:behind` | `behind` | `in back of` | `be kind`, `be hide` |
| `prep:in_front_of` | `in front of` | `front` | `in phone of` |
| `prep:between` | `between` | — | `be queen`, `be twin` |
| `prep:above` | `above` | `over` | `about`, `a bug` |
| `prep:with` | `with` | `wearing`, `has`, `got` | `which`, `wish`, `what`, `we` |
| `prep:without` | `without` | `no`, `not`, `doesnt have` | `with out`, `which out` |
| `prep:for` | `for` | `for you`, `for me` | `four`, `fall`, `from` |
| `prep:and` | `and` | `plus`, `also` | `ant`, `end`, `hand`, `an` |
| `prep:or` | `or` | — | `all`, `are`, `for`, `on` |
| `prep:from` | `from` | — | `farm`, `for`, `front` |
| `prep:here` | `here` | `right here` | `hear`, `ear`, `hair` |
| `prep:there` | `there` | `over there` | `their`, `where`, `dare` |

---

## 15. 礼貌与功能语块（`polite`，27 个概念）

| 概念 ID | 标准词 | 同义/变体 | 常见 ASR 误识别 |
|---|---|---|---|
| `polite:please` | `please` | `plz` | `cheese`, `police`, `place`, `peace` |
| `polite:thank_you` | `thank you` | `thanks`, `thank you very much`, `thanks a lot` | `think you`, `sank you` |
| `polite:youre_welcome` | `youre welcome` | `welcome`, `no problem` | `your welcome` |
| `polite:sorry` | `sorry` | `excuse me`, `pardon` | `story`, `carry`, `scary` |
| `polite:hello` | `hello` | `hi`, `hey`, `good morning`, `good afternoon` | `yellow`, `hollow`, `halo` |
| `polite:goodbye` | `goodbye` | `bye`, `bye bye`, `see you`, `see you later` | `good buy`, `by` |
| `polite:yes` | `yes` | `yeah`, `yep`, `yup`, `sure`, `ok`, `okay`, `of course` | `yeah`, `yet`, `guess` |
| `polite:no` | `no` | `nope`, `nah`, `not`, `never`, `no way` | `know`, `now`, `snow` |
| `polite:maybe` | `maybe` | `perhaps`, `not sure` | `baby`, `may be` |
| `polite:again` | `again` | `one more time`, `say it again`, `say that again` | `a gain`, `against` |
| `polite:help` | `help` | `help me`, `hint`, `i dont know` | `held`, `health` |
| `polite:wait` | `wait` | `hold on`, `one second` | `wet`, `white`, `weight` |
| `polite:i_mean` | `i mean` | `actually`, `sorry i mean` | `i me`, `amen` |
| `polite:cancel` | `never mind` | `cancel`, `forget it`, `no more`, `put it back` | `never mine` |
| `polite:can_i_have` | `can i have` | `may i have`, `could i have` | `can i half`, `can i had` |
| `polite:i_want` | `i want` | `i would like`, `id like`, `i need`, `give me` | `i won`, `i one` |
| `polite:here_you_are` | `here you are` | `here you go`, `heres`, `here is`, `here are` | `hear you are`, `here we are` |
| `polite:do_you_want` | `do you want` | `would you like`, `how about`, `you can have` | `do you one` |
| `polite:take_this` | `take this` | `try this`, `use this`, `for you` | `talk this`, `take list` |
| `polite:is_it` | `is it` | `is he`, `is she`, `are they` | `easy`, `visit`, `it is` |
| `polite:can_it` | `can it` | `can he`, `can she` | `can eat`, `candy` |
| `polite:does_it_have` | `does it have` | `has it got`, `do it have` | `does it half`, `that it have` |
| `polite:does_it_like` | `does it like` | `does it eat`, `does it love` | `does it light`, `does it right` |
| `polite:does_it_live` | `does it live` | `is it in` | `does it leaf`, `does it left` |
| `polite:i_think` | `i think` | `my guess`, `i guess` | `i thank`, `i sink` |
| `polite:whats_wrong` | `whats wrong` | `are you okay`, `are you alright` | `what long`, `what song` |
| `polite:good` | `good` | `great`, `awesome`, `cool`, `nice` | `got`, `wood`, `food` |

---

## 汇总统计

| 类别 | 概念数量 |
|---|---:|
| 1. 颜色 (`color`) | 16 |
| 2. 数字与数量词 (`number` + `quantifier`) | 37 |
| 3. 大小与形状 (`size` + `shape`) | 24 |
| 4. 动物与幻想生物 (`animal`) | 46 |
| 5. 食物与饮料 (`food`) | 46 |
| 6. 服饰与配件 (`clothing`) | 24 |
| 7. 身体部位 (`body`) | 18 |
| 8. 玩具与学习用品 (`toy_school`) | 25 |
| 9. 家居与日常物品 (`home_item`) | 28 |
| 10. 感受、状态与需求 (`feeling`) | 22 |
| 11. 天气与自然环境 (`weather_nature`) | 24 |
| 12. 能力与动作动词 (`ability`) | 26 |
| 13. 生物与物品特征 (`feature`) | 24 |
| 14. 位置与属性介词 (`preposition`) | 16 |
| 15. 礼貌与功能语块 (`polite`) | 27 |
| **合计** | **403** |
