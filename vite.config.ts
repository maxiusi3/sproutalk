import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  // 相对路径，打包结果放到任何目录下都能打开。
  base: './',
  // 麦克风只在 HTTPS 下可用；默认保留自签名证书供局域网 iPad 测试，本地可用 --mode http。
  plugins: mode === 'http' ? [] : [basicSsl()],
  server: { host: true },
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        speechSpike: 'speech-spike.html',
        christmas: 'christmas.html',
      },
    },
  },
  test: { include: ['src/**/*.test.ts'] },
}));
