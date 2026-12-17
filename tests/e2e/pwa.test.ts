import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const requestedBase = process.env.PLAYWRIGHT_BASE_PATH ?? '/ruokolo';
const base = requestedBase === '/' ? '' : requestedBase;
const scopePath = base + '/';

async function waitForShell(page: Page) {
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration?.active?.state === 'activated';
  }, undefined, { timeout: 15_000 });
}

async function startJournal(page: Page) {
  await page.getByRole('button', { name: 'Get started' }).click();
  await expect(page.getByRole('button', { name: 'Day options', exact: true })).toBeVisible();
}

test('manifest and all icons resolve within the installed application scope', async ({ page, request }) => {
  await page.goto('settings/');
  const manifestUrl = await page.locator('link[rel=manifest]').evaluate((link) => (link as HTMLLinkElement).href);
  const manifestResponse = await request.get(manifestUrl);
  const manifest = await manifestResponse.json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.name).toBe('Ruokolo');
  expect(manifest.short_name).toBe('Ruokolo');
  for (const key of ['start_url', 'scope', 'id']) expect(new URL(manifest[key], manifestUrl).pathname).toBe(scopePath);
  for (const icon of manifest.icons) {
    const location = new URL(icon.src, manifestUrl);
    expect(location.pathname.startsWith(scopePath)).toBe(true);
    const bytes = await (await request.get(location.href)).body();
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    const size = Number(icon.sizes.split('x')[0]);
    expect(bytes.readUInt32BE(16)).toBe(size);
    expect(bytes.readUInt32BE(20)).toBe(size);
  }
  expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === 'maskable')).toBe(true);
  const apple = await page.locator('link[rel=apple-touch-icon]').evaluate((link) => (link as HTMLLinkElement).href);
  const touch = await (await request.get(apple)).body();
  expect(touch.readUInt32BE(16)).toBe(180);
});

test('first offline visits, route reloads and journal edits use only the app shell cache', async ({ page, context }) => {
  await page.goto('./');
  await startJournal(page);
  await waitForShell(page);
  await page.evaluate(async () => {
    const scope = (await navigator.serviceWorker.ready).scope;
    await caches.open('synthetic-sibling-cache');
    await caches.open('eatpattern-shell:' + encodeURIComponent(new URL(scope + 'sibling/').href) + ':synthetic');
  });
  const expectedScope = new URL(scopePath, page.url()).href;
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(expectedScope);
  await context.setOffline(true);
  const offline = await context.newPage();
  for (const [route, heading] of [['calendar/', 'Calendar'], ['insights/', 'Insights'], ['challenges/', 'Challenges'], ['settings/', 'Settings']]) {
    const response = await offline.goto(new URL(route, expectedScope).href);
    expect(response?.fromServiceWorker()).toBe(true);
    await expect(offline.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await offline.reload();
    await expect(offline.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  }
  await offline.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Today' }).click();
  await expect(offline.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await offline.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
  await offline.getByLabel('Day note', { exact: true }).fill('Offline synthetic entry');
  await offline.getByRole('button', { name: 'Save day note' }).click();
  await expect(offline.getByText('Day note saved.')).toBeVisible();
  await offline.reload();
  await offline.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
  await expect(offline.getByLabel('Day note', { exact: true })).toHaveValue('Offline synthetic entry');
  await offline.getByRole('link', { name: 'Settings', exact: true }).click();
  await offline.getByLabel('Show plant logging').check();
  await offline.getByRole('link', { name: 'Today', exact: true }).click();
  await offline.getByRole('button', { name: 'Add plants' }).click();
  const search = offline.getByRole('searchbox', { name: 'Search plants' });
  await search.fill('Maracuja');
  await offline.getByRole('button', { name: 'Add plant Passion fruit' }).click();
  await expect(search).toHaveValue('');
  await search.fill('avocados');
  await offline.getByRole('button', { name: 'Add plant Avocado' }).click();
  await expect(search).toHaveValue('');
  await offline.reload();
  await expect(offline.getByText('2 logged today',{exact:true})).toBeVisible();
  const snapshot = await offline.evaluate(async (scope) => {
    const owned = 'eatpattern-shell:' + encodeURIComponent(scope) + ':';
    const keys = await caches.keys();
    const shells = await Promise.all(keys.filter((key) => key.startsWith(owned)).map(async (key) => {
      const cache = await caches.open(key);
      const requests = await cache.keys();
      const pages = await Promise.all(requests.filter((request) => new URL(request.url).pathname.endsWith('/'))
        .map(async (request) => (await cache.match(request))?.text()));
      return { urls: requests.map((request) => request.url), pages };
    }));
    return { keys, urls: shells.flatMap(({ urls }) => urls), pages: shells.flatMap(({ pages }) => pages) };
  }, expectedScope);
  expect(snapshot.keys).toContain('synthetic-sibling-cache');
  expect(snapshot.urls.every((url) => new URL(url).pathname.startsWith(scopePath))).toBe(true);
  expect(snapshot.pages.join('')).not.toContain('Offline synthetic entry');
  await expect(offline.goto(new URL('another-app-synthetic/', expectedScope).href)).rejects.toThrow();
  await context.setOffline(false);
});

test('a waiting update leaves a draft alone, reloads by choice and preserves storage', async ({ page }) => {
  const built = resolve('build');
  const original = await readFile(resolve(built, 'service-worker.js'), 'utf8');
  const stamp = original.match(/["'](\d{13})["']/)?.[1];
  expect(stamp).toBeTruthy();
  let edition = 1;
  const mime: Record<string, string> = {
    '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
    '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png'
  };
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
      if (pathname === '/lifecycle-fixture') { response.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>Lifecycle fixture</title>'); return; }
      if (pathname === '/sibling/worker.js' || pathname === '/foreign-worker.js') {
        response.writeHead(200, { 'Content-Type': 'text/javascript' }).end("self.addEventListener('install', () => self.skipWaiting());");
        return;
      }
      if (!pathname.startsWith(scopePath)) { response.writeHead(404).end(); return; }
      const relative = decodeURIComponent(pathname.slice(scopePath.length));
      const root = built;
      const target = resolve(root, relative + (relative === '' || relative.endsWith('/') ? 'index.html' : ''));
      if (!target.startsWith(root + sep)) { response.writeHead(404).end(); return; }
      const body = relative === 'service-worker.js' && edition === 2
        ? original.replace(stamp!, stamp + '-updated') : await readFile(target);
      response.writeHead(200, {
        'Content-Type': mime[extname(target)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store'
      }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Temporary test server did not start');
  const url = 'http://127.0.0.1:' + address.port + scopePath;
  try {
    await page.goto(new URL('/lifecycle-fixture', url).href);
    await page.evaluate(async (scope) => {
      const prefix = 'eatpattern-shell:' + encodeURIComponent(scope) + ':';
      await caches.open(prefix + 'obsolete-fixture-1');
      await caches.open(prefix + 'obsolete-fixture-2');
      await navigator.serviceWorker.register('/sibling/worker.js', { scope: '/sibling/' });
    }, url);
    await page.goto(url);
    await startJournal(page);
    await waitForShell(page);
    const controlled = await page.context().newPage();
    await controlled.goto(url);
    await page.close();
    page = controlled;
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
    await page.getByLabel('Day note', { exact: true }).fill('Unsubmitted synthetic draft');
    await page.evaluate(async () => {
      await caches.open('other-synthetic-application');
      const currentScope = (await navigator.serviceWorker.ready).scope;
      await caches.open('eatpattern-shell:' + encodeURIComponent(currentScope + 'other/') + ':old');
    });
    edition = 2;
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    await expect(page.getByText('A Ruokolo update is ready.')).toBeVisible();
    await expect(page.getByLabel('Day note', { exact: true })).toHaveValue('Unsubmitted synthetic draft');
    await page.getByRole('button', { name: 'Save day note' }).click();
    await expect(page.getByText('Day note saved.')).toBeVisible();
    await page.getByRole('button', { name: 'Review update' }).click();
    await Promise.all([
      page.waitForNavigation(),
      page.getByRole('button', { name: 'Reload and update' }).click()
    ]);
    await page.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
    await expect(page.getByLabel('Day note', { exact: true })).toHaveValue('Unsubmitted synthetic draft');
    await expect(page.getByRole('link', { name: 'Ruokolo', exact: true })).toBeVisible();
    const manifest = await (await page.request.get(new URL('manifest.webmanifest', url).href)).json();
    expect(manifest).toMatchObject({ name: 'Ruokolo', id: './', start_url: './', scope: './' });
    expect(await page.evaluate(() => caches.keys())).toContain('other-synthetic-application');
    expect(await page.evaluate((scope) => caches.keys().then((keys) => keys.includes('eatpattern-shell:' + encodeURIComponent(scope + 'other/') + ':old')), url)).toBe(true);
    expect(await page.evaluate(() => caches.keys().then((keys) => keys.some((key) => key.includes('obsolete-fixture'))))).toBe(false);
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(({ scope }) => new URL(scope).pathname))).toContain('/sibling/');
    await page.evaluate(async (scope) => {
      const own = await navigator.serviceWorker.getRegistration(scope);
      await own?.unregister();
      await navigator.serviceWorker.register('/foreign-worker.js', { scope });
    }, url);
    await page.waitForFunction(async (scope) => (await navigator.serviceWorker.getRegistration(scope))?.active?.scriptURL.endsWith('/foreign-worker.js'), url);
    await page.goto(new URL('settings/#install', url).href);
    await expect(page.getByText('Another service worker controls this app path.', { exact: false })).toBeVisible();
    expect(await page.evaluate(async (scope) => (await navigator.serviceWorker.getRegistration(scope))?.active?.scriptURL, url)).toContain('/foreign-worker.js');
  } finally {
    await new Promise<void>((done) => { server.close(() => done()); server.closeAllConnections(); });
  }
});
