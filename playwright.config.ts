import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  workers: 1,
  use: {
    baseURL: 'https://localhost:5174',
    ignoreHTTPSErrors: true,
    viewport: { width: 1024, height: 768 },
    launchOptions: process.env.PLAYWRIGHT_CHROME_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH } : {},
  },
  // 测试直接导入运行模块；不能复用带有 HMR 时间戳的开发服务器。
  webServer: { command: 'npx vite --host localhost --port 5174 --strictPort', url: 'https://localhost:5174', ignoreHTTPSErrors: true, reuseExistingServer: false },
});
