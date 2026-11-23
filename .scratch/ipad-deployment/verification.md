# iPad 公网测试版发布验证（2026-10-29）

## 发布结果

- 站点：https://maxiusi3.github.io/justalk-ipad-test/
- 公开产物仓库：https://github.com/maxiusi3/justalk-ipad-test
- 发布提交：`1ad9d2006a50b6cee100c265646f505a104f9322`，`main` 分支根目录。
- GitHub Pages 构建为 `built`，错误为空，`https_enforced: true`。
- HTTPS 首页返回 HTTP 200；HTTP 返回 301，转到对应 HTTPS 地址。
- 发布副本 `.deploy/ipad-site/` 已提交并推送，与 `origin/main` 同步。
- 开发仓库仍在 `codex/resume-v1`，原有和本轮源码修改均未暂存、未提交；没有给开发仓库设置发布产物远程。
- 已有旧 `maxiusi3/JusTalk` 是不同的 Next.js 项目，未修改；其 `main` 仍为 `2364f6d8dc4158343c117ab1c031423d15e94b30`。

## 发布包收紧

新增 `scripts/ipad-build.test.mjs`，先运行真实构建证明旧配置泄漏六张美术原图、未使用的背景及 `spike/`。
首次测试按预期失败，然后修改 `vite.config.ts`：禁用 `public/` 全目录复制，按 `ART_LIST` 逐个输出素材。
`--mode ipad-test` 只构建游戏入口，附带 `.nojekyll` 与 `robots.txt`；默认构建保留本地双入口。

发布包约 2.0 MiB：游戏 HTML、两个 JS、一个 CSS、12 张运行素材和两份发布元文件。
公开仓库另外包含测试说明 `README.md`。没有 source map、原图、测试夹具、内部文档、密钥或本地绝对路径。
标记扫描不替代安全审计，但本次未命中私钥、GitHub/OpenAI token、source map、开发地址或本地路径模式。

页面明确标示公网测试版，并区分游戏不上传音视频与 GitHub Pages 托管日志。
不收录声明不作为访问控制；没有授权素材再分发，不声称已满足正式发行条件。

## 本机验证

环境：Node.js `22.22.2`，已有 Google Chrome。

```sh
npm run test:ipad-build
npm run build
npm test
npm run test:content-cli
npm run build:ipad
PLAYWRIGHT_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:e2e
git diff --check
```

- 发布包回归 1 通过；实际读出所有产物并逐字节核对素材。
- 类型检查、双入口构建、iPad 单入口构建通过。
- 单元测试 18 个文件，186 通过、3 TODO；TODO 为正式内容验收，不算通过。
- CLI 测试 9 通过。
- 浏览器回归 32 通过，包含素材超时/缺失的几何回退、语音收尾、录屏、本机统计和五关流程。
- 子目录静态服务 `http://localhost:5175/justalk-ipad-test/` 的生产包冒烟通过。
- Phaser 大包警告保留；修正 Vite 配置的 TypeScript 扩展名后不再新增 native-loader 警告。

## 线上验证与首次失败

```sh
PLAYWRIGHT_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:ipad-site -- https://maxiusi3.github.io/justalk-ipad-test/
```

首次线上冒烟：HTML 与所有图片逐一下载、字节对比和未公开路径 404 检查均通过；
但实际浏览器开局后仅观察到 2/12 图片成功响应，严格的全部素材断言失败。
首次没有保存请求级时序，不能认定具体原因，也不能把失败隐去。

随后仅给冒烟脚本增加网络诊断和失败前截图，没有修改已发布游戏、放宽断言或延长素材超时。
第二次完整线上运行通过：12 张图片全部完成，请求耗时 721–1695 ms，没有请求失败或页面异常。
独立 curl 抽查三张图为 HTTP 200，耗时约 1.6–2.0 秒。现有资料符合暂时性加载波动，但不能唯一归因于 CDN 或线路。

通过项：

- 实际线上 HTML 与当前 `dist/index.html` 相同；12 张素材与本机原运行文件字节相同。
- `/spike/`、原图、源码、`HANDOFF.md` 和 `.env` 均返回 404。
- 家长入口未预勾选，选择前无游戏 Canvas、不请求麦克风。
- 不开麦模式可用触屏开始、选关、进入关卡并产生命中；横竖屏 Canvas 均在视口内。
- 窄屏家长入口不横向溢出；微信仅显示 Safari 引导，分享地址不带调试参数。
- 线上截图在 `test-results/ipad-public-landscape.png`、`test-results/ipad-public-portrait.png`。
- 请求诊断在 `test-results/ipad-public-network.json`；这些测试输出不公开发布。

## 仍待真机

本机网络配置了代理；本轮不证明中国大陆直连速度、稳定性或 Apple 语音服务可达性。
桌面 Chromium 触屏/尺寸模拟不等于 iPad Safari，真实麦克风、唱读准确率、语音/录屏并行及系统分享仍需实机。
旧 `spike/` 有独立的识别文字持久化和测试者输入，尚无家长同意入口，因此只留本地，不开放公网。
正式内容、素材使用权、运营信息和名称确认仍未完成，按 `DEPLOYMENT.md` 真机步骤继续验收。
