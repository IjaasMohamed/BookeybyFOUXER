import { defineConfig } from '@playwright/test';
import { chromiumPath } from './scripts/chromium.mjs';

const baseURL = 'http://127.0.0.1:3101';
export default defineConfig({
  testDir: './tests/e2e',
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL, launchOptions: { executablePath: chromiumPath() },
    screenshot: 'only-on-failure', trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: { command: 'pnpm start --hostname 127.0.0.1 --port 3101', url: baseURL, reuseExistingServer: false },
});
