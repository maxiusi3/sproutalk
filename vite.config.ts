import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 相对路径，打包结果放到任何目录下都能打开。
  base: './',
  // 麦克风只在 HTTPS 下可用；自签名证书足够在局域网里用 iPad 测试。
  plugins: [basicSsl()],
  server: { host: true },
  build: { rollupOptions: { input: { spike: 'spike/index.html' } } },
  test: { include: ['src/**/*.test.ts'] },
});
