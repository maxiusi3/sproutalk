---
labels: [ready-for-agent]
---

# 圣诞节点「圣诞小镇大救援」（全四种小游戏类型 + Boss 战）

## 背景与目标

基于已有的语音即控制器架构（`SpeechInput`、`judge`、`say`/`speak`、家长同意页、键盘假输入、结算与星级），制作圣诞节主题节点「圣诞小镇大救援」。捣蛋的雪怪王把圣诞夜冻住了，玩家和伙伴开口说英语，帮圣诞老人救回圣诞夜。

本节点覆盖全部四种小游戏类型及最终 Boss 战（共 5 关，关卡 id 101–105，复用 `justalk-stars` 进度存储）：

| id | 关卡 | 小游戏类型 | 场景 key | 要点 |
|---|---|---|---|---|
| 101 | 点亮圣诞树 | 寻宝 | `xmas-decorate` | 7 件挂饰依次出现，说出名字，挂饰飞上树；最后 `"big star"` 点亮整棵树。说错不扣生命，原地重试；首次出现的词先示范 |
| 102 | 雪橇送礼 | 跑酷 | `xmas-sleigh` | 雪橇自动前进，障碍靠近时子弹时间慢放：高障碍喊 `"Fly up!"`，低障碍喊 `"Go down!"`，经过房子喊 `"Merry Christmas!"` 投下礼物。说错撞上并扣生命，障碍过去 |
| 103 | 唱圣诞歌守护礼物 | 唱儿歌打僵尸（复用 `LevelSim`） | `level` | *Jingle Bells* 对应铃铛塔，*We Wish You a Merry Christmas* 对应礼物炮；雪怪从右往左走向圣诞树 |
| 104 | 送礼物给小朋友 | 解谜（NPC） | `xmas-gifts` | 窗口里的小朋友说 `"I want a teddy bear!"`，屏幕给出 3 个礼物选项，玩家说出正确礼物。不提前示范；连续两次沉默后再示范；纠正时慢速示范答案 |
| 105 | 雪怪王 | Boss 战 | `xmas-boss` | 共 3 段、9 个提示，每次成功扣 Boss 1 点血：① 躲雪球（3 个 Fly up / Go down）；② 唱 *Jingle Bells* 2 句充能；③ 语言对决（Boss 用中文 `zh-CN` 喊，玩家说英文，4 个） |

## 规则与约束

- **判定与纠正**：命中、部分命中都算成功；说错扣生命（101 不扣）；沉默不扣生命，给提示后重来（104 连续两次沉默后再示范）；连续 3 次说错进入纠正（慢速示范，最多 3 次，用完也继续）。
- **星级**：与 `LevelSim` 一致，`(命中 + 0.5 × 部分命中) / (命中 + 部分命中 + 说错)`，≥0.8 得 3 星，≥0.6 得 2 星，否则 1 星。
- **词稿与音频**：*Jingle Bells*（1857）与 *We Wish You a Merry Christmas*（传统颂歌）均属公有领域；词稿最终仍待开发者人工确认。圣诞示范当前使用 TTS 朗读（`say()`），不渲染旋律领唱音轨。
- **视觉与功能边界**：本版统一使用 emoji 加简单几何与飘雪背景占位；AI 美术、本机录屏实验增强与本机统计（103 跳过 `metrics.levelStarted/levelCompleted`）暂不专门适配或接入圣诞关卡。
- **术语注意**：不使用「装扮圣诞树」，避免与词汇表中的外观道具「装扮」混淆。

## 完成标准

1. 纯逻辑层 `src/xmas/`、`src/game/prompt-loop.ts` 与 `src/xmas/aliases.ts` 完整实现，并通过单元测试与平衡测试。
2. `src/audio/tts.ts` 导出 `say()` 与 `hasSingingVoice()`，标题页及游戏内单词/指令/中文对决均可发声并正确支持中止与语言参数。
3. `title`、`xmas-map`、`xmas-decorate`、`xmas-sleigh`、`xmas-gifts`、`xmas-boss`、103 关 `level` 圣诞主题和 `result` 全部打通，保持万圣节现有点击坐标 `(512, 440)` 不变。
4. `npx tsc`、`npx vitest run`、`npm run test:content-cli`、`npx vite build`、`npm run build:ipad` 全部零错误通过，且 `e2e/` 含新增 `e2e/xmas.spec.ts` 全部通过，视觉截图无遮挡越界。
