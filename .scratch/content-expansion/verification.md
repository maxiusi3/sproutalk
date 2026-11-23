# 六首内容技术准备验收

日期：2026-10-28 至 2026-10-29。分支：`codex/resume-v1`。
基线为已有五个关卡、三首草稿、156 项单元测试和三个内容 TODO；本轮词稿由开发者事后人工处理。

## 已完成的技术范围

- `src/content/manual-song-pack.ts` 校验六个固定 ID、非空标题/版本/来源、显式使用确认和每首四个短歌句；使用实际判定分词器，拒绝稀疏数组，返回独立的规范化数据。
- `src/content/expansion.ts` 返回六种防御塔、九种僵尸及五个关卡；前三个关卡配置保持不变，第 4、5 个关卡补足六种克制关系；不修改输入数据或注册到游戏。
- `src/level/expansion.test.ts` 在每次跟读间隔 6、8、10 秒下模拟五个关卡：全命中均为三星胜利，实际使用全部六首测试输入并击倒六种特殊僵尸；持续沉默均失败。
- `scripts/check-song-pack.mjs` 只读本地 UTF-8 JSON，限制 64 KiB，拒绝非普通文件，不回显输入文字、不上传、不激活游戏内容。
- 人工填写入口为 `../songs/manual-song-pack.json`，字段说明为 `../songs/manual-handoff.md`。空模板不通过是预期行为，使用确认字段不是法律核验。

校验、稀疏数组、数据隔离和扩充配置均先有失败测试，再有实现。收尾补测还发现：
只用只读模式打开命名管道，会在 `open` 等待写入方，导致之后的普通文件检查无法执行。
新测试先因 5 秒子进程超时失败；加入 `O_NONBLOCK` 后能检查类型并返回退出码 1，九项 CLI 测试全部通过。
新增的目录与非法 UTF-8 测试也通过。命名管道测试在 Windows 跳过，本轮实际验证平台是 macOS。

## 最终检查

| 检查 | 结果 |
|---|---|
| `npx tsc` | 通过 |
| `npx vitest run` | 18 个文件，186 通过、3 TODO |
| `npm run test:content-cli` | 9 通过 |
| `npx vite build` | 游戏与 spike 双入口通过；Phaser 大包警告仍存在 |
| 本机 Chrome 全量 Playwright | 32 通过；无自动重试 |
| `git diff --check` | 通过 |
| 原有 `catalog.ts`、`types.ts`、`levels.ts` | 相对基线未修改 |
| 生产包夹具隔离 | 4 个输出 JS 均不含三处测试标记；测试输入仅从测试文件导入 |

核心构建产物仍为 `main-CrlR4ICF.js` 和 `main-B70KIsnk.js`。
这与“扩充模块未被运行时引用”的代码检查相符，不替代正式接入验收。

## 浏览器首次失败与复跑

首次全量结果为 30 通过、2 失败，不能算作成功：

1. `e2e/metrics.spec.ts:56` 动态导入 `/src/game/main.ts` 失败，页面显示加载失败回退。
2. `e2e/metrics.spec.ts:83` 等待结算场景失败；测试耗时约 16 分钟。

系统日志记录 2026-10-28 22:40:31 因 `Low Power Sleep` 进入休眠，
22:56:33 唤醒，休眠 962 秒，与第二项异常耗时重合。
这不能证明第一项模块加载失败也由休眠引起，其根因尚未确定。

确认电脑接上电源后，仅使用命令作用域的防闲置休眠，保留失败追踪：

```sh
PLAYWRIGHT_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
  caffeinate -i npx playwright test e2e/metrics.spec.ts --trace=retain-on-failure
PLAYWRIGHT_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
  caffeinate -i npx playwright test --trace=retain-on-failure
```

专项 5/5 通过，全量 32/32 通过，两次都未启用自动重试；未修改运行时代码、测试断言或超时来掩盖失败。
首轮失败上下文与本轮原始输出暂存于 `/tmp/justalk-content-verify.7SYX1d/`；临时文件可能被系统清理，核心证据已记在本文。

## 尚未完成

- 运行时仍保留原有三首草稿；六首人工内容、对应排版与实际语音节奏未验收，三个正式内容 TODO 保留。
- 测试夹具不是词稿，不用于发行。标题、版本、来源、使用依据，以及旋律、演唱和伴奏由人工确认后再接入。
- 新增单位只有几何绘制；正式图片、iPad 真机、真实麦克风与分享仍需对应专项验收。
- 匿名排行榜和远程统计未实现，仍依赖托管与数据处理规则。
- 保留既有工作区改动，未暂存、未提交。
