import { defineConfig, devices } from '@playwright/test';

const browser = process.env.PLAYWRIGHT_BROWSER === 'firefox' ? devices['Desktop Firefox'] : devices['Desktop Chrome'];
const origin = 'http://localhost:4173';
const requestedBase = process.env.PLAYWRIGHT_BASE_PATH ?? '/ruokolo';
const base = requestedBase === '/' ? '' : requestedBase;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: requestedBase === '/' ? 'test-results/root-pwa' : 'test-results',
  use: { baseURL: `${origin}${base}/`, ...browser },
  webServer: {
    command: 'npm run build && npm run preview -- --host localhost --port 4173 --strictPort',
    env: { BASE_PATH: base },
    url: `${origin}${base}/`,
    timeout: 120_000
  }
});
