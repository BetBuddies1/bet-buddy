import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5173/bet-buddy/',
    channel: process.env.BROWSER_CHANNEL ?? 'chrome',
    viewport: { width: 360, height: 640 },
    hasTouch: true,
  },
  webServer: [
    { command: 'npm run dev -- --port 5173 --strictPort', url: 'http://127.0.0.1:5173/bet-buddy/', reuseExistingServer: !process.env.CI },
    { command: 'npm run preview -- --host 127.0.0.1 --port 4187 --strictPort', url: 'http://127.0.0.1:4187/bet-buddy/' },
  ],
});
