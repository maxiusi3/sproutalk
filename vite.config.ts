import basicSsl from '@vitejs/plugin-basic-ssl';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { ART_LIST } from './src/art/manifest.ts';
import { XMAS_ART_LIST } from './src/art/xmas-manifest.ts';

export default defineConfig(({ mode }) => ({
  // 相对路径，打包结果放到任何目录下都能打开。
  base: './',
  // 麦克风只在 HTTPS 下可用；自签名证书足够在局域网里用 iPad 测试。
  plugins: [basicSsl(), {
    name: 'runtime-art-only',
    apply: 'build',
    generateBundle() {
      // Do not publish archived originals or other files added to public/.
      for (const asset of [...ART_LIST, ...XMAS_ART_LIST]) {
        this.emitFile({ type: 'asset', fileName: asset.file, source: readFileSync(new URL(`./public/${asset.file}`, import.meta.url)) });
      }
      if (mode === 'ipad-test') {
        this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' });
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: 'User-agent: *\nDisallow: /\n' });
      }
    },
  }],
  server: { host: true },
  build: {
    copyPublicDir: false,
    rollupOptions: { input: mode === 'ipad-test' ? { main: 'index.html' } : { main: 'index.html', spike: 'spike/index.html' } },
  },
  test: { include: ['src/**/*.test.ts'] },
}));
