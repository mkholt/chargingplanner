import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig, devices } from '@playwright/test';

// The HTML reporter and test runner resolve their output paths independently.
// Use absolute paths so both outputs match the CI artifact upload paths.
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const E2E_PORT = 5174;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true, // Enable parallel test execution
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : 4, // Use more workers locally
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(repoRoot, 'playwright-report'), open: 'never' }],
  ],
  outputDir: path.join(repoRoot, 'test-results'),
  timeout: 30000, // 30 seconds per test (reduced from 60)
  use: {
    baseURL: E2E_BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 10000, // 10 seconds for actions (reduced from 15)
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    // Uncomment to enable Firefox testing
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 5'] },
    },
    // Uncomment after running: npx playwright install webkit
    // {
    //   name: 'mobile-safari',
    //   use: { ...devices['iPhone 12'] },
    // },
  ],
  webServer: {
    command: `npm run dev -- --port ${E2E_PORT}`,
    url: E2E_BASE_URL,
    reuseExistingServer: !process.env.CI,
    env: {
      VITE_USE_MOCK_API: 'true',
    },
  },
});
