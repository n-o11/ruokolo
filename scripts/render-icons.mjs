import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [source, filename, size] of [
    ['eatpattern.svg', 'eatpattern-192.png', 192],
    ['eatpattern.svg', 'eatpattern-512.png', 512],
    ['eatpattern-maskable.svg', 'eatpattern-maskable-512.png', 512],
    ['eatpattern.svg', 'apple-touch-icon.png', 180]
  ]) {
    const svg = await readFile(new URL('../static/' + source, import.meta.url), 'utf8');
    await page.setViewportSize({ width: size, height: size });
    await page.setContent('<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>' + svg);
    await page.screenshot({ path: fileURLToPath(new URL('../static/' + filename, import.meta.url)), omitBackground: true });
  }
} finally {
  await browser.close();
}
