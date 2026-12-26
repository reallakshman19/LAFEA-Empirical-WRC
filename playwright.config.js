import { defineConfig, devices } from '@playwright/test';

const browserChannel = process.env.PLAYWRIGHT_BROWSER_CHANNEL || 'chromium';
const serverPort = process.env.PLAYWRIGHT_SERVER_PORT || '5173';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  // CI: stop before the job's 45-minute limit, so a stuck test is named in the report instead of the job being cancelled.
  // 35 minutes since 2026-12-26: the 230 app tests took 17 to 24.8 minutes, by the machine, and ran out of the 25 they had on the slowest ones.
  globalTimeout: process.env.CI ? 35 * 60_000 : 0,
  // CI also writes every test's time and outcome, uploaded with the report when the job fails.
  reporter: process.env.CI ? [['list'], ['json', { outputFile: 'test-results/timings.json' }]] : 'list',
  use: {
    baseURL: `http://localhost:${serverPort}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: browserChannel },
    },
  ],
  webServer: {
    command: `npx vite --port ${serverPort} --strictPort`,
    url: `http://localhost:${serverPort}`,
    reuseExistingServer: !process.env.CI,
  },
});
