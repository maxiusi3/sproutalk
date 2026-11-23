# 本机统计接续计划

按依赖在当前会话执行，保留已有修改，不暂存或提交。

## 设计边界

沿用第一版白名单和单独同意约束。现在先实现可验证的本机观察点，不创建虚假的服务端。
默认关闭；`?metrics=local` 只开放本机诊断。家长单独勾选、答题并点击确认后才允许统计；
语音同意与统计同意相互独立。拒绝不影响语音跟读或键盘假输入。

- `src/metrics/local-metrics.ts`：纯 TypeScript 计数器，六类事件；每次试玩的开局及关卡漏斗去重；导出类计数上限 100，超出标明截断；不接受任意属性。
- `src/game/metrics.ts`：创建当前页面的唯一统计实例，不含 HTTP、存储或设备标识；通过显式输入类型与解锁状态标注测试数据。
- `src/game/metrics-ui.ts`：家长同意和结算诊断对话框；报告只包含版本、固定用途标识、输入类别、解锁标志、六个计数与截断标志。导出是本机 JSON，不是上传。
- `src/game/boot.ts`、`src/game/scenes/level.ts`：观察实际开局、关卡开始与胜利，不修改 `LevelSim` 或星级规则。
- `src/game/scenes/result.ts`、`src/game/recording-ui.ts`：结算提供查看入口；只有下载已请求和系统分享已交接时计数。异步回调绑定当前统计生命周期，撤回后的迟到回调无效。

六个报告键：`consented_game_opened`、`first_level_started`、`first_level_completed`、
`all_levels_completed`、`video_download_requested`、`video_share_handoff`。
第一个只表示家长同意后开始本次游戏，不回填同意前的浏览记录；完成全部关卡只计算本次页面，
不读取本机历史星级。已有三个儿歌 TODO 保留原状。

## 执行与验收

1. [x] 先写 `src/metrics/local-metrics.test.ts` 并验证失败：默认关闭、同意后开局、重复关卡去重、失败不完成、五关全部完成、无效 ID、撤回清空、迟到导出隔离、报告字段白名单与计数上限。实现后运行 `npx vitest run src/metrics/local-metrics.test.ts`，12 项通过，类型检查通过。
2. [x] 先写 `e2e/metrics.spec.ts` 验证当前缺少本机统计同意入口。接入同意与观察点、结算查看/导出/撤回；保留原家长设置行为和现有视觉样式，不增加游玩期间的按钮。首批 3 项浏览器测试通过。
3. [x] 浏览器验证未同意不采集、答错不开启、同意统计不等于同意麦克风、真实五关路径去重、失败不计完成、家长门槛、窄屏、导出内容和撤回；在现有录屏测试中验证取消不计数、下载请求与分享交接独立。另用先失败再通过的测试验证 `pagehide` 清空计数、关闭报告并释放导出 URL。
4. [x] 运行 `npx tsc`、`npx vitest run`、`npx vite build`、本机 Chrome 全量 Playwright、`git diff --check`。125 条单元测试通过、3 TODO；18 项浏览器测试通过。更新交接、README 和 `verification.md`；远程接口/部署/保存删除规则仍标未实现。

## 完整远程统计仍需的决定

托管地址、运营主体、家长同意范围、保存期限、删除方式以及匿名去重口径。当前没有远程
客户端、收集端、限流服务或队列，不把本机诊断报告称作正式指标。
