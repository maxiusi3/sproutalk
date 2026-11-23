# 语音收尾验证（2026-10-28）

## 复现与修复

`src/speech/browser-recognition.test.ts` 首次运行 6 项：4 项失败、2 项通过。
失败分别为超时 abort 抛异常、stop 抛异常、离场 abort 抛异常，以及结束后的迟到回调继续触发。
这是边界故障注入，不声称已在 iPad 上观察到这些原生异常。

`src/speech/browser-recognition.ts` 的修复：

- `finish()` 统一清理两个定时器、AbortSignal 订阅和全部识别事件回调。
- 保留在事件队列中的回调检查已结束状态，不修改返回值或通知 `onInterim`。
- 主动放弃先完成本次等待，再尝试原生 abort；浏览器异常不让等待无限悬挂。
- stop 正常返回时继续等待最终结果；stop 抛异常时记录故障并进入同一收尾路径。
- 保留最早的服务故障，不用后续超时替换它；未改跟读判定或故障恢复交互。

补充正常超时返回最终结果、保留最早服务故障两个回归，语音专项现为 8 项。
`e2e/speech.spec.ts` 在真实桌面 Chrome 中注入识别器：通过家长同意进入语音关卡，
离场时模拟 abort 抛异常，确认返回选关、仅调用一次中止、清空回调且没有页面异常。
这条测试不访问真实麦克风，也不调用 Apple 识别服务。

## 全量命令与结果

```sh
npx tsc
npx vitest run
npx vite build
PLAYWRIGHT_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npx playwright test
git diff --check
```

- 类型检查通过。
- 单元测试 16 个文件、156 通过、3 TODO。三个 TODO 仍是六首儿歌验收，不计为通过。
- 游戏与 spike 双入口构建通过，保留原有 Phaser 包体积警告。
- 浏览器测试 30 通过，含原有美术、音效、五个关卡、隐私、统计、录屏及新增语音退出回归。
- 差异检查通过；修改未暂存、未提交。

## 边界

- 若原生 abort 本身失败，JavaScript 可以结束等待、停止处理事件，但不能据此保证硬件麦克风已关闭。
- iPad Safari 真实识别、中止、开麦提示及录屏抢占仍需 `.scratch/tech-spike/` 真机验收。
- MDN 本轮查询确认：stop 尝试返回已有识别结果，abort 不尝试返回结果；实现保留该区别。
  参考：https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/stop 和
  https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/abort 。
