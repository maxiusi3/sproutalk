# 先做 H5 版（Phaser + TypeScript），再用 Capacitor 打包成 iPad App

产品的目标设备是 iPad，我们先后考虑过 Godot 和原生 Swift，最后决定先用 Phaser 3 + TypeScript 做一个浏览器版本，等需求验证之后再用 Capacitor 打包上架。原因是开发者完全依靠 AI 写代码，也没有 iOS 和游戏开发经验：JS/TS 是 AI 生成代码质量最高的生态；浏览器里直接就能运行和调试；发一个链接到微信群，测试家庭就能玩上。

## Considered Options

- **Godot**：没有成熟的 iOS 语音识别或发音评测插件；iOS 上的 GDExtension 只能静态链接，限制较多；也找不到"语音交互 + 教育 + iOS"的先例。
- **原生 Swift + SpriteKit**：和语音能力集成得最好，但必须有 Mac 和 Xcode 才能运行；AI 的训练数据和调试反馈都不如 Web；也没法靠一个链接分发给测试用户。

## Consequences

- 第一版能用的语音能力受浏览器限制，详见 ADR-0002。
- iOS 版只是在 Web 代码外面套一层壳。需要原生能力（比如离线语音识别）时，通过 Capacitor 插件补上。
