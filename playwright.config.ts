// Web end-to-end tests (#195): the exported web build against a throwaway local Supabase.
// Run through scripts/test-e2e.sh, which starts the stack, seeds it and builds dist/ first.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  // One browser at a time: tests share the seed accounts, and parallel browsers starved the local stack
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0, // a red test is a real problem (docs/TESTING.md); no reruns until green
  // The event page makes about 15 requests; on a busy local stack each can take 1 to 3 s
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:8082',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'node scripts/serve-web.mjs 8082', url: 'http://localhost:8082', reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
