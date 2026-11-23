# iPad 公网测试版部署

## 目标与边界

- 试玩地址：https://maxiusi3.github.io/justalk-ipad-test/
- 发布仓库：https://github.com/maxiusi3/justalk-ipad-test
- Pages 来源：发布仓库 `main` 分支根目录，使用 `.nojekyll`，无需服务器、域名或付费服务。
- 发布仓库是公开的，仅保存编译产物、12 张运行素材和测试说明。当前开发仓库不关联此远程，不推送内部文档、原图或开发历史。
- 发布副本位于忽略目录 `.deploy/ipad-site/`，与当前开发仓库的 Git 历史独立。旧 `maxiusi3/JusTalk` 不属于此次发布，保持不变。
- 测试版不是正式发行，也不是私密环境。`robots.txt` 与 `noindex` 只请求搜索引擎不收录，不限制访问。
- 旧 `spike/` 保存测试者和识别文字，尚无家长同意入口；本次不在公网发布。可继续通过本地 HTTPS 验证页使用，不能把游戏的隐私说明套用给它。
- 页面披露 GitHub Pages 托管日志与 Apple 语音服务，不新增远程统计、账号或音视频上传。

## 验证与构建

Node.js 22.18 或更新版本。在项目根目录运行：

```sh
npm ci
npm run typecheck
npm test
npm run test:content-cli
npm run test:ipad-build
PLAYWRIGHT_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:e2e
npm run build:ipad
```

`build:ipad` 是单入口公开包，`build` 仍为本地双入口包。不要用普通 `build` 的结果直接更新测试站。
所有构建均禁用 `public/` 的全目录复制，只按 `src/art/manifest.ts` 输出运行素材；新增图片必须登记。
`test:ipad-build` 用临时目录执行真实发布构建，检查文件白名单、素材字节、相对子目录路径及不收录声明。
它不覆盖当前 `dist/`。

## 更新已有测试站

先完成验证和 `npm run build:ipad`。如果 `.deploy/ipad-site/` 不存在，从发布仓库克隆：

```sh
mkdir -p .deploy
git clone https://github.com/maxiusi3/justalk-ipad-test.git .deploy/ipad-site
```

在更新副本中确认没有他人未提交修改，再执行：

```sh
git -C .deploy/ipad-site status --short --branch
git -C .deploy/ipad-site pull --ff-only
git -C .deploy/ipad-site rm -r --ignore-unmatch -- assets art
cp -R dist/. .deploy/ipad-site/
git -C .deploy/ipad-site add -- .nojekyll robots.txt index.html assets art
git -C .deploy/ipad-site diff --cached --check
git -C .deploy/ipad-site diff --cached --stat
git -C .deploy/ipad-site commit -m "Update iPad testing prototype"
git -C .deploy/ipad-site push origin main
```

删除的是发布副本里可重新生成的旧资源，避免哈希变化后留下过时 JS。保留测试说明 `README.md`。
若发布副本有未知修改、远程出现意外文件或快进失败，停止核对，不强推、不清理他人的改动。
不应将整个开发目录复制到该公开仓库。

## 确认部署

```sh
gh api repos/maxiusi3/justalk-ipad-test/pages --jq '{html_url,status,https_enforced,source}'
gh api repos/maxiusi3/justalk-ipad-test/pages/builds/latest --jq '{status,commit,error}'
PLAYWRIGHT_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:ipad-site -- https://maxiusi3.github.io/justalk-ipad-test/
```

线上冒烟会逐字节对照当前 `dist/index.html` 和全部运行素材，验证未发布路径返回 404、家长同意前不初始化游戏、
不开麦触屏开局、横竖屏和微信引导。它使用桌面 Chromium，不证明真实 iPad 语音或录屏；截图输出到忽略的 `test-results/`。
Pages 完成构建后缓存可能需要短暂刷新；不要把构建排队当作网址已经上线。

## 真机验收

1. 用 iPad Safari 打开普通试玩地址，建议横屏；先测不开麦触屏路径、五个关卡、暂停和退出。
2. 回到家长入口，阅读说明、勾选同意并完成算式，再测示范、正常跟读、部分跟读、沉默和说错。
3. 检查拒绝麦克风、识别失败时是否可恢复；暂停、退出和切后台后观察系统麦克风提示。
4. 先用系统录屏；另测 `?record=local` 时逐次授权，检查真实声音、回放、分享和取消。实验与语音同时运行可能抢占麦克风。
5. 记录 iPad 型号、iPadOS/Safari 版本、网络类型、加载耗时和错误；不要把玩家个人信息或音视频提交到公开仓库。
6. 大陆网络可达性、Apple 识别服务、真实童声/唱读和录屏仍以实际设备结果为准。失败不应通过放宽判定掩盖。

正式发行仍受内容权利、运营主体、隐私联系方式、名称及完整功能验收约束，见 `docs/compliance.md`。
