module: game/
level: L2
parent: ../../CLAUDE.md
members:
  app.ts: 主应用编排器，协调委托会话、语音/唱段/变声循环、?scene=gallery 与舞台同步
  shell-template.ts: 静态 DOM 骨架装配器，将家长中文弹窗隔离在 #game-stage 之外
  hud-render.ts: 纯英文小镇与委托 HUD 模板层，受零中文静态门禁保护
  modals.ts: 中文家长同意门禁、微信引导、录屏分享与学习摘要弹窗控制器
  pwa.ts: 生产环境 Service Worker 注册与 ?nosw 开关守卫
  pwa.test.ts: PWA Service Worker 注册守卫单元测试
  layout.ts: 纯逻辑小镇地标坐标计算器，与画布渲染解耦
  theme.ts: Meadow Lane 绘本设计色板与美术宽度常量
  types.ts: 舞台状态、视觉度量与 StageHandle 契约类型
  styles.css: 舞台、HUD 与弹窗响应式样式表
  stage/: Canvas2D 绘本舞台引擎子模块（无 Phaser 依赖）
protocol: 变更时更新此头部，然后检查 CLAUDE.md
