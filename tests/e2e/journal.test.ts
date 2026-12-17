import { expect, test, type Page } from '@playwright/test';

test.use({ timezoneId: 'Europe/Berlin' });

async function seed(page: Page) {
  await page.clock.setFixedTime(new Date('2024-03-15T12:00:00Z'));
  await page.goto('calendar/');
  await expect(page.locator('.month-grid')).toBeVisible();
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('eatpattern');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(['trackers', 'dailyObservations', 'logEntries', 'days'], 'readwrite');
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
        const trackers = transaction.objectStore('trackers');
        const fruit = 'food:fruit';
        const water = 'lifestyle:water-intake';
        const vegan = 'abstinence:vegan-day';
        const home = 'meals:home-cooked-main-meals';
        const takeout = 'meals:takeaway-delivery';
        const headache = 'symptoms:headache';
        const retired = 'food:processed-meat';
        for (const id of [fruit, water, vegan, home, takeout, headache, retired]) {
          const request = trackers.get(id);
          request.onsuccess = () => trackers.put({
            ...request.result, enabled: id !== retired, archived: id === retired,
            color: id === water ? '#567a9a' : id === fruit ? '#71976a' : undefined
          });
        }
        const observations = transaction.objectStore('dailyObservations');
        for (const [trackerId, date, state] of [
          [fruit, '2024-02-29', 'positive'], [fruit, '2024-03-01', 'positive'], [fruit, '2024-03-03', 'negative'],
          [fruit, '2024-03-04', 'unknown'], [retired, '2024-02-29', 'positive'],
          [vegan, '2024-03-01', 'positive'], [vegan, '2024-03-05', 'positive'],
          [home, '2024-03-02', 'positive'], [headache, '2024-03-06', 'negative'],
          [headache, '2024-03-09', 'positive']
        ]) observations.put({ trackerId, date, state });
        for (const [date, amount, unit] of [['2024-03-01', 0, 'L'], ['2024-03-03', 500, 'mL'], ['2024-03-04', 2, 'glasses']]) {
          observations.put({ trackerId: water, date, state: 'positive', value: { kind: 'number', measure: 'quantity', unit, amount } });
        }
        const events = transaction.objectStore('logEntries');
        events.put({ id: 'meal-one', trackerId: takeout, date: '2024-03-01', state: 'positive', meal: { ingredients: 'unknown' } });
        events.put({ id: 'meal-two', trackerId: home, date: '2024-03-04', state: 'positive', meal: { ingredients: 'known' } });
        events.put({ id: 'food-one', trackerId: fruit, date: '2024-03-09', state: 'positive', food: { name: 'Apple' } });
        transaction.objectStore('days').put({ date: '2024-03-01', note: 'Synthetic journal entry', reviewed: true });
      });
    } finally { database.close(); }
  });
  await page.reload();
}

test('calendar edits backdated days, includes archived rows, and displays leap-year cells', async ({ page }) => {
  await seed(page);
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(page.getByRole('link', { name: /Mar 1, 2024.*records/ })).toBeVisible();
  await page.getByLabel('Calendar view').selectOption('matrix');
  const matrix = page.getByRole('region', { name: 'Scrollable tracker matrix' });
  await expect(matrix.getByRole('link', { name: /Water intake.*Mar 1, 2024.*0 L/ }).locator('.mark-number')).toHaveText('0');
  await expect(matrix.getByRole('link', { name: /Fruit.*Mar 4, 2024.*Unknown/ })).toBeVisible();
  expect(await matrix.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  await expect(matrix.locator('tbody th[scope="row"]').first()).toHaveCSS('position', 'sticky');
  await expect(matrix.getByRole('columnheader', { name: 'Monthly total' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Compact matrix' }).check();
  await expect(matrix).toHaveClass(/compact/);
  await page.getByLabel('Jump to month').fill('2024-02');
  await page.getByText('Select trackers', { exact: false }).first().click();
  await page.getByRole('checkbox', { name: 'Processed meat (archived)' }).check();
  await expect(matrix.getByRole('link', { name: /Processed meat.*Feb 29, 2024.*Yes/ })).toBeVisible();
  await matrix.getByRole('link', { name: /Fruit.*Feb 29, 2024.*Yes/ }).click();
  await page.getByRole('link', { name: 'Edit entry' }).click();
  await expect(page.getByLabel('Log date')).toHaveValue('2024-02-29');
  const dialog = page.getByRole('dialog', { name: 'Fruit' });
  await dialog.getByRole('button', { name: 'No', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'No', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('link', { name: 'Calendar', exact: true }).click();
  await page.getByLabel('Calendar view').selectOption('annual');
  await page.getByRole('combobox', { name: 'Annual tracker' }).selectOption('food:fruit');
  const february = page.getByRole('region', { name: 'February' });
  await expect(february.locator('.day-mark')).toHaveCount(29);
  await expect(february.getByRole('link', { name: /Fruit.*Feb 29, 2024.*No/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'April' }).locator('.day-mark[data-state="future"]')).toHaveCount(30);
  await page.getByLabel('Jump to year').fill('2023');
  await page.getByLabel('Jump to year').blur();
  await expect(february.locator('.day-mark')).toHaveCount(28);
});

test('insights separates records and events, handles uncertainty and filters periods', async ({ page }) => {
  await seed(page);
  await page.getByRole('link', { name: 'Insights', exact: true }).click();
  await page.getByRole('button',{name:'Overview',exact:true}).click();
  await page.getByRole('button', { name: 'Open statistics for Vegan day' }).click();
  const vegan = page.getByRole('dialog', { name: 'Vegan day' });
  await expect(vegan.getByText('2 / 15 days recorded')).toBeVisible();
  await expect(vegan.locator('.state-counts div').filter({ hasText: 'Unknown' })).toContainText('1');
  await expect(vegan.locator('.state-counts div').filter({ hasText: 'Confirmed' })).toContainText('1');
  await vegan.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByText('Group statistics', { exact: true }).click();
  await expect(page.getByText('2 recorded meal-origin events.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Open statistics for Water intake' }).click();
  await expect(page.getByRole('dialog', { name: 'Water intake' }).getByText('Total 0.5 · Average 0.25 · Min 0', { exact: false })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Water intake' }).getByText('quantity (glasses)', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('combobox', { name: 'Period' }).selectOption('previousMonth');
  await page.getByRole('button', { name: 'Open statistics for Processed meat' }).click();
  await expect(page.getByRole('dialog', { name: 'Processed meat' }).getByText('1 / 29 days recorded')).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('combobox', { name: 'Period' }).selectOption('custom');
  await page.getByLabel('From', { exact: true }).fill('2024-02-29');
  await page.getByLabel('To', { exact: true }).fill('2024-03-02');
  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByRole('combobox', { name: 'Tracker group' }).selectOption('food');
  await page.getByRole('combobox', { name: 'Tracker', exact: true }).selectOption('food:fruit');
  await page.getByRole('button', { name: 'Open statistics for Fruit' }).click();
  await expect(page.getByRole('dialog', { name: 'Fruit' }).getByText('2 / 3 days recorded')).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Trends', exact: true }).click();
  await page.getByRole('combobox', { name: 'Interval' }).selectOption('month');
  await page.getByText('Trend data table', { exact: true }).click();
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(3);
});

test('captures Calendar and Insights in both themes at mobile and desktop widths', async ({ page }) => {
  await seed(page);
  const output = 'test-results/calendar-insights';
  for (const [width, height, size] of [[390, 870, 'mobile'], [1440, 1000, 'desktop']] as const) {
    await page.setViewportSize({ width, height });
    await page.getByRole('link', { name: 'Calendar', exact: true }).click();
    await expect(page.locator('.month-grid')).toBeVisible();
    if (size === 'desktop') await page.getByLabel('Calendar view').selectOption('matrix');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: output + '/calendar-' + size + '-' + scheme + '.png', animations: 'disabled' });
    }
    await page.getByRole('link', { name: 'Insights', exact: true }).click();
  await page.getByRole('button',{name:'Overview',exact:true}).click();
    await expect(page.locator('.insight-tile').first()).toBeVisible();
    if (size === 'mobile') {
      await page.getByRole('button', { name: 'Filter' }).click();
      await page.getByRole('combobox', { name: 'Tracker group' }).selectOption('meals');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (size === 'mobile') {
      const contentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width, height: contentHeight });
    }
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: output + '/insights-' + size + '-' + scheme + '.png', animations: 'disabled', fullPage: true });
    }
  }
});

test.describe('journal navigation without a service worker', () => {
  test.use({ serviceWorkers: 'block' });

  test('keeps dates, tracker identifiers and synthetic journal text out of HTTP requests', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      requests.push(decodeURIComponent(url.pathname + url.search) + ' ' + (request.postData() ?? '') +
        ' ' + (request.headers().referer ?? ''));
    });
    await seed(page);
    await page.getByLabel('Calendar view').selectOption('matrix');
    const cell = page.getByRole('link', { name: /Headache.*Mar 9, 2024.*Yes/ });
    const href = await cell.getAttribute('href');
    expect(href).toContain('#journal?');
    expect(new URL(href!, page.url()).search).toBe('');
    await cell.click();
    await page.getByRole('link', { name: 'Edit entry' }).click();
    await expect(page.getByRole('dialog', { name: 'Headache' })).toBeVisible();
    await expect(page.getByLabel('Log date')).toHaveValue('2024-03-09');
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();
    await page.goForward();
    await expect(page.getByRole('dialog', { name: 'Headache' })).toBeVisible();
    const reload = await page.reload();
    expect(reload?.fromServiceWorker()).toBe(false);
    expect(new URL(reload!.request().url()).search).toBe('');
    await expect(page.getByRole('dialog', { name: 'Headache' })).toBeVisible();
    await page.getByRole('dialog', { name: 'Headache' }).getByRole('button', { name: 'No', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Headache' }).getByRole('button', { name: 'No', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Close dialog' }).click();
    const nav = page.getByRole('navigation', { name: 'Primary' });
    await nav.getByRole('link', { name: 'Insights' }).click();
    await page.getByRole('button', { name: 'Patterns', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Explore a pattern' })).toBeVisible();
    await nav.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('link', { name: 'Challenges', exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Challenges', exact: true })).toBeVisible();
    await nav.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('link', { name: 'Data & backups' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON backup' }).click();
    await download;
    for (const request of requests) {
      expect(request).not.toMatch(/tracker=|date=|2024-03-09|symptoms:headache|Synthetic journal entry|food:fruit|medication:/i);
    }
  });
});

test('Calendar marks entries that Patterns excludes as conflicting', async ({ page }) => {
  await seed(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('eatpattern');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('logEntries', 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.objectStore('logEntries').put({ id: 'synthetic-conflict', trackerId: 'symptoms:headache', date: '2024-03-06', state: 'positive' });
      });
    } finally { db.close(); }
  });
  await page.reload();
  await page.getByLabel('Calendar view').selectOption('matrix');
  const link = page.getByRole('link', { name: /Headache.*Mar 6, 2024.*Conflicting entries; excluded from Patterns/ });
  await expect(link).toHaveText('±');
});

test('a fragment link opens the historical tracker offline with an active service worker', async ({ page, context }) => {
  await seed(page);
  await page.getByLabel('Calendar view').selectOption('matrix');
  const cell = page.getByRole('link', { name: /Headache.*Mar 9, 2024.*Yes/ });
  const href = new URL((await cell.getAttribute('href'))!, page.url());
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
  await context.setOffline(true);
  const offline = await context.newPage();
  const response = await offline.goto(href.href);
  expect(response?.fromServiceWorker()).toBe(true);
  expect(href.search).toBe('');
  await expect(offline.getByRole('dialog', { name: 'Headache' })).toBeVisible();
  await expect(offline.getByLabel('Log date')).toHaveValue('2024-03-09');
});
