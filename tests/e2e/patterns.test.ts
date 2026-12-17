import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Berlin' });

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name, exact: true }).click();
const shot = (page: Page, name: string) => process.env.CAPTURE_REGRESSION_SCREENSHOTS ? page.screenshot({ path: 'test-results/patterns/' + name + '.png', animations: 'disabled', fullPage: page.viewportSize()!.width > 760 }) : Promise.resolve();

async function seed(page: Page) {
  await page.clock.setFixedTime(new Date('2024-03-12T12:00:00Z'));
  await page.goto('./');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('eatpattern');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(['trackers', 'dailyObservations'], 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        const trackers = tx.objectStore('trackers');
        const food = 'food:red-meat', symptom = 'symptoms:abdominal-discomfort';
        const water = 'lifestyle:water-intake', mood = 'lifestyle:mood';
        for (const id of [food, symptom, water, mood, 'abstinence:caffeine-free', 'lifestyle:fasting']) {
          const request = trackers.get(id);
          request.onsuccess = () => trackers.put({ ...request.result, enabled: true });
        }
        const rows = tx.objectStore('dailyObservations');
        const day = (index: number) => new Date(Date.UTC(2024, 0, index + 1)).toISOString().slice(0, 10);
        for (let index = 0; index < 60; index++) {
          rows.put({ trackerId: 'abstinence:caffeine-free', date: day(index), state: index % 2 ? 'negative' : 'positive' });
          rows.put({ trackerId: 'lifestyle:fasting', date: day(index), state: 'positive',
            value: { kind: 'number', measure: 'duration', unit: 'h', amount: index % 2 ? 10 : 12 } });
          rows.put({ trackerId: food, date: day(index), state: index < 20 ? 'positive' : 'negative' });
          rows.put({ trackerId: symptom, date: day(index + 1),
            state: index < 12 || (index >= 20 && index < 26) ? 'positive' : 'negative' });
          rows.put({ trackerId: water, date: day(index), state: 'positive',
            value: { kind: 'number', measure: 'quantity', unit: 'L', amount: index % 2 ? 0 : 1 } });
          rows.put({ trackerId: mood, date: day(index), state: 'positive',
            value: { kind: 'number', measure: 'rating', unit: 'score', amount: index % 3 === 0 ? 1 : 4 } });
        }
        rows.put({ trackerId: mood, date: '2024-03-12', state: 'positive',
          value: { kind: 'number', measure: 'rating', unit: 'score', amount: 4 } });
        rows.put({ trackerId: food, date: '2024-03-12', state: 'positive' });
      });
    } finally { database.close(); }
  });
  await page.reload();
}

async function openPatterns(page: Page) {
  await page.getByRole('button', { name: 'Patterns', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Explore a pattern' })).toBeVisible();
}

test('rebrands Today and compares recorded groups with counts, offsets and editable saved patterns', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.wordmark')).toHaveText('ruokolo');
  await expect(page.getByRole('heading', { name: 'Welcome to Ruokolo' })).toBeVisible();
  await shot(page, 'branding');
  await seed(page);
  await expect(page.getByRole('article', { name: 'Mood', exact: true })).toContainText('Good');
  await shot(page, 'today');
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await page.getByRole('button', { name: 'Trends', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Trends', exact: true })).toBeVisible();
  await openPatterns(page);
  await shot(page, 'selection');
  await page.getByRole('combobox', { name: 'Compare', exact: true }).selectOption('food:red-meat');
  await page.getByRole('combobox', { name: 'With', exact: true }).selectOption('symptoms:abdominal-discomfort');
  await page.getByRole('combobox', { name: 'When?', exact: true }).selectOption({ label: 'Following day' });
  await expect(page.getByText('Not enough data yet')).toBeVisible();
  await expect(page.getByText('No recorded days', { exact: true })).toBeVisible();
  await page.getByText('How this was calculated', { exact: true }).click();
  await expect(page.getByText('After eating red meat · 10 more days needed')).toBeVisible();
  await page.getByText('How this was calculated', { exact: true }).click();
  await shot(page, 'insufficient');
  await page.getByRole('combobox', { name: 'Time period', exact: true }).selectOption('days90');
  await expect(page.getByRole('region', { name: 'Fictional example', exact: true }).getByText('12 of 20 days')).toBeVisible();
  await expect(page.getByText('6 of 40 days')).toBeVisible();
  await expect(page.getByRole('region',{name:'Fictional example',exact:true}).getByText('60%',{exact:true})).toBeVisible();
  await expect(page.getByText('15%', { exact: true })).toBeVisible();
  await page.getByRole('heading', { name: 'Abdominal discomfort', exact: true }).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await shot(page, 'results');
  if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: 'test-results/first-experience/10b-pattern-comparison.png', animations: 'disabled' });
  await page.getByText('How this was calculated', { exact: true }).click();
  await expect(page.getByText('+45 percentage points')).toBeVisible();
  await expect(page.getByText('60 of 89 possible day pairs compared · 29 excluded.', { exact: false })).toBeVisible();
  await page.getByText('After eating red meat · 12 of 20').click();
  await expect(page.getByText('Jan 1, 2024 → Jan 2, 2024 · Yes')).toBeVisible();
  await page.getByText('Advanced comparison', { exact: true }).click();
  await page.getByLabel('Compare all four timings').check();
  await expect(page.getByRole('table', { name: 'Comparison by timing' }).locator('tbody tr')).toHaveCount(4);
  await page.getByRole('button', { name: 'Save comparison' }).click();
  await page.getByLabel('Pattern name').fill('Red meat and next day');
  await page.getByRole('button', { name: 'Save pattern', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Red meat and next day', exact: true })).toBeVisible();
  await page.reload();
  await openPatterns(page);
  await page.getByRole('button', { name: 'Open Red meat and next day', exact: true }).click();
  await expect(page.locator('.pattern-bars').getByText('60%', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Red meat and next day', exact: true })).toContainText('Following day · 60% and 15%');
  await page.setViewportSize({ width: 1365, height: 900 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(1365);
  await shot(page, 'saved');

  const todayLink = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Today' });
  const historical = new URL((await todayLink.getAttribute('href'))!, page.url());
  historical.hash = 'journal?date=2024-01-02&tracker=symptoms%3Aabdominal-discomfort';
  await page.goto(historical.href);
  const correction = page.getByRole('dialog', { name: 'Abdominal discomfort' });
  await correction.getByRole('button', { name: 'No', exact: true }).click();
  await expect(correction.getByRole('button', { name: 'No', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await correction.getByRole('button', { name: 'Close dialog' }).click();
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await openPatterns(page);
  await page.getByRole('button', { name: 'Open Red meat and next day', exact: true }).click();
  await expect(page.locator('.pattern-bars').getByText('11 of 20 days')).toBeVisible();

  await page.getByRole('button', { name: 'Options for Red meat and next day' }).click();
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await page.getByLabel('Pattern name').fill('Red meat and digestion');
  await page.getByRole('button', { name: 'Save pattern', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Red meat and digestion', exact: true })).toBeVisible();
  await nav(page, 'Settings');
  await page.getByRole('link', { name: 'Data & backups' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON backup' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^Ruokolo-/);
  const backup = await readFile(await download.path());
  expect(JSON.parse(backup.toString()).data.patterns).toHaveLength(1);
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await openPatterns(page);
  await page.getByRole('button', { name: 'Open Red meat and digestion', exact: true }).click();
  await page.getByRole('button', { name: 'Options for Red meat and digestion' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Remove comparison' }).click();
  await expect(page.getByRole('heading', { name: 'Saved patterns' })).toHaveCount(0);
  await expect(page.locator('.pattern-bars').getByText('11 of 20 days')).toBeVisible();

  await nav(page, 'Settings');
  await page.getByRole('link', { name: 'Data & backups' }).click();
  await page.getByLabel('Choose backup file').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: backup });
  const preview = page.getByRole('dialog', { name: 'Restore preview' });
  await expect(preview.getByText('Saved patterns')).toBeVisible();
  await preview.getByLabel('Type REPLACE to confirm').fill('REPLACE');
  await preview.getByRole('button', { name: 'Replace journal from backup' }).click();
  await expect(page.getByText('Backup restored.', { exact: true })).toBeVisible();
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await openPatterns(page);
  await page.getByRole('button', { name: 'Open Red meat and digestion', exact: true }).click();
  await expect(page.locator('.pattern-bars').getByText('11 of 20 days')).toBeVisible();
});

test('evaluates a numeric threshold and a rating category offline', async ({ page, context }) => {
  await seed(page);
  await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
  await context.setOffline(true);
  const offline = await context.newPage();
  const response = await offline.goto(new URL('insights/', page.url()).href);
  expect(response?.fromServiceWorker()).toBe(true);
  await openPatterns(offline);
  await offline.getByRole('combobox', { name: 'Compare', exact: true }).selectOption('lifestyle:water-intake');
  await offline.getByRole('combobox', { name: 'With', exact: true }).selectOption('lifestyle:mood');
  await expect(offline.locator('.rating-frequency')).toHaveCount(10);
  await offline.getByText('Advanced comparison').click();
  await offline.getByLabel('Set a cutoff for Water intake').check();
  await offline.getByLabel('Choose ratings for Mood').check();
  await offline.getByRole('combobox', { name: 'Compare condition', exact: true }).selectOption('below');
  await offline.getByLabel('Compare value').fill('0.5');
  await expect(offline.getByLabel('Compare unit')).toHaveValue('L');
  await offline.getByRole('button', { name: 'Very bad', exact: true }).click();
  await offline.getByRole('combobox', { name: 'Time period', exact: true }).selectOption('days90');
  await expect(offline.getByRole('heading', { name: 'Mood rated Very bad' })).toBeVisible();
  await expect(offline.getByText('10 of 30 days', { exact: true })).toHaveCount(2);
  await expect.poll(() => offline.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await shot(offline, 'numeric-rating');
  await offline.getByRole('heading', { name: 'Mood rated Very bad' }).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await shot(offline, 'numeric-results');
});


test('visualises tracker-specific monthly statistics and sparse data on mobile and desktop', async ({ page }) => {
  await seed(page);
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  const mood = page.getByRole('article', { name: 'Mood', exact: true });
  const water = page.getByRole('article', { name: 'Water intake', exact: true });
  await expect(mood).toContainText('Most recorded');
  await page.getByLabel('Show trackers without observations',{exact:true}).check();
  await expect(water).toContainText('No values yet');
  await shot(page, 'overview-sparse');
  await page.getByRole('combobox', { name: 'Period', exact: true }).selectOption('previousMonth');
  await expect(water).toContainText('0.483 L');
  const details = page.getByRole('dialog');
  await water.getByRole('button').click();
  await expect(details.locator('.insight-bar-slot.zero').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await mood.getByRole('button').click();
  await expect(details.getByRole('list', { name: 'Recorded levels' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Open statistics for Red meat' }).click();
  await expect(details.locator('[data-state=negative]').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await shot(page, 'overview-mobile');
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot(page, 'overview-dark');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const controls = await page.evaluate(() => {
    const button = [...document.querySelectorAll('button.insight-open')].at(-1)?.getBoundingClientRect();
    const nav = document.querySelector('nav[aria-label=Primary]')?.getBoundingClientRect();
    return Boolean(button && nav && button.bottom < nav.top);
  });
  expect(controls).toBe(true);
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'overview-desktop');
});

test('compares fasting and ratings immediately and reopens a saved automatic comparison', async ({ page }) => {
  await seed(page);
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await openPatterns(page);
  const combo = (name: string) => page.getByRole('combobox', { name, exact: true });
  await combo('Compare').selectOption('abstinence:caffeine-free');
  await combo('With').selectOption('lifestyle:fasting');
  await combo('Time period').selectOption('days90');
  await expect(page.getByLabel('With value')).not.toBeVisible();
  const bars = page.locator('.pattern-bars');
  await expect(bars).toContainText('Average 12h');
  await expect(bars).toContainText('Average 10h');
  await expect(bars).toContainText('On days with caffeine');
  await expect(page.locator('.finding')).toContainText('longer on caffeine-free days');
  await expect(page.locator('.pattern-results')).toContainText('60 of 90 possible days');
  await page.getByRole('button', { name: 'Save comparison' }).click();
  await page.getByLabel('Pattern name').fill('Caffeine and fasting');
  await page.getByRole('button', { name: 'Save pattern', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Caffeine and fasting' })).toContainText('12h and 10h');
  await page.reload();
  await openPatterns(page);
  await page.getByRole('button', { name: 'Open Caffeine and fasting' }).click();
  await expect(bars).toContainText('Average 12h');
  await combo('With').selectOption('lifestyle:mood');
  await expect(bars.locator('.rating-frequency')).toHaveCount(10);
  await expect(bars.locator('.rating-frequency').first()).toContainText('Very bad');
  await expect(bars.locator('.rating-frequency').first()).toContainText('10 · 33.3%');
  await expect(bars).not.toContainText('Average');
  await combo('When?').selectOption({ label: 'Two days later' });
  await expect(page.locator('.pattern-results')).toContainText('58 of 88 possible day pairs');
});
