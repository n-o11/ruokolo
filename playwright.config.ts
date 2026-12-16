import { defineConfig, devices } from '@playwright/test';

const browser = process.env.PLAYWRIGHT_BROWSER === 'firefox' ? devices['Desktop Firefox'] : devices['Desktop Chrome'];
// Bind the client and preview to the same loopback family on dual-stack hosts.
const origin = 'http://127.0.0.1:4173';
const requestedBase = process.env.PLAYWRIGHT_BASE_PATH ?? '/ruokolo';
const base = requestedBase === '/' ? '' : requestedBase;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: requestedBase === '/' ? 'test-results/root-pwa' : 'test-results',
  use: { baseURL: `${origin}${base}/`, ...browser },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    env: { BASE_PATH: base },
    url: `${origin}${base}/`,
    timeout: 120_000
  }
});
