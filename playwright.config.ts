import { defineConfig, devices } from '@playwright/test';

const externalBaseUrl = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: externalBaseUrl ?? 'https://localhost:5173',
    ignoreHTTPSErrors: true,
    viewport: { width: 1024, height: 768 },
  },
  webServer: externalBaseUrl
    ? undefined
    : {
        command: 'npx vite --port 5173 --strictPort',
        url: 'https://localhost:5173',
        ignoreHTTPSErrors: true,
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
      },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
  ],
});
