import { defineConfig, devices } from '@playwright/test';

// Dedicated port so the E2E run never attaches to a dev server (5173) or a manually started API (3000).
const E2E_PORT = 4317;
const isCI = process.env['CI'] !== undefined;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${String(E2E_PORT)}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Always test a fresh production build served by the production entry point.
    command: 'npm run build && npm start',
    url: `http://127.0.0.1:${String(E2E_PORT)}/api/clients`,
    env: { PORT: String(E2E_PORT) },
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
