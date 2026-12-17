import { defineConfig, devices } from '@playwright/test';

const browsers=process.env.PLAYWRIGHT_BROWSER ? [process.env.PLAYWRIGHT_BROWSER] : ['chromium','firefox'];
// Bind the client and preview to the same loopback family on dual-stack hosts.
const origin = 'http://127.0.0.1:4173';
const requestedBase = process.env.PLAYWRIGHT_BASE_PATH ?? '/ruokolo';
const base = requestedBase === '/' ? '' : requestedBase;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: requestedBase === '/' ? 'test-results/root-pwa' : 'test-results/browser',
  workers: 4,
  projects:browsers.map(name=>({name,use:{...devices[name==='firefox'?'Desktop Firefox':'Desktop Chrome']}})),
  use: { baseURL: `${origin}${base}/`, actionTimeout: 10000 },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    env: { BASE_PATH: base },
    url: `${origin}${base}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
});
