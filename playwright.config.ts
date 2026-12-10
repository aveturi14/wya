// Web end-to-end tests (#195): the exported web build against a throwaway local Supabase.
// Run through scripts/test-e2e.sh, which starts the stack, seeds it and builds dist/ first.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false, // tests share the seed accounts, like the database scripts
  forbidOnly: !!process.env.CI,
  retries: 0, // a red test is a real problem (docs/TESTING.md); no reruns until green
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:8082',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'node scripts/serve-web.mjs 8082', url: 'http://localhost:8082', reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
