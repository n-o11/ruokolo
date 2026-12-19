import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Berlin' });

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name, exact: true }).click();
const tile = (page: Page, name: string) => page.getByRole('article', { name, exact: true });
const close = (page: Page) => page.getByRole('button', { name: 'Close dialog' }).click();
const shot = (page: Page, name: string) => process.env.CAPTURE_REGRESSION_SCREENSHOTS ? page.screenshot({ path: 'test-results/tracker-inputs/' + name + '.png', animations: 'disabled' }) : Promise.resolve();

async function seed(page: Page) {
  await page.clock.setFixedTime(new Date('2026-01-03T12:00:00Z'));
  await page.goto('./');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('eatpattern');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['trackers', 'dailyObservations'], 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        const trackers = tx.objectStore('trackers');
        for (const id of ['lifestyle:mood', 'lifestyle:energy-level', 'lifestyle:stress-level', 'lifestyle:sleep-quality',
          'lifestyle:sleep-duration', 'lifestyle:water-intake', 'lifestyle:fasting', 'symptoms:headache', 'medication:painkillers', 'food:fruit']) {
          const read = trackers.get(id);
          read.onsuccess = () => trackers.put({ ...read.result, enabled: true });
        }
        tx.objectStore('dailyObservations').put({ trackerId: 'lifestyle:mood', date: '2026-01-02', state: 'positive' });
      });
    } finally { db.close(); }
  });
  await page.reload();
}

test('rates directly, renders historical labels, and corrects an earlier boolean mood entry', async ({ page }) => {
  await seed(page);
  for (const [name, selection] of [['Mood', 'Good'], ['Energy level', 'Moderate'], ['Stress level', 'Moderate'], ['Sleep quality', 'Fair']]) {
    await tile(page, name).getByRole('button', { name: ['Mood','Energy level','Stress level'].includes(name) ? 'Details for ' + name : 'Open ' + name + ' details' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('button', { name: /^(Yes|No|Add event|Edit details)$/ })).toHaveCount(0);
    if (name === 'Mood') await shot(page, 'mood');
    await sheet.getByRole('button', { name: selection, exact: true }).click();
    if (name === 'Sleep quality') await expect(tile(page, name).locator('.tile-value')).toHaveText(selection);
    else await expect(tile(page,name).getByRole('button',{name:selection,exact:true})).toHaveAttribute('aria-pressed','true');
  }
  await tile(page, 'Mood').scrollIntoViewIfNeeded();
  await shot(page, 'today-ratings');
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await tile(page, 'Mood').getByRole('button', { name: 'Open statistics for Mood' }).click();
  const insight = page.getByRole('dialog', { name: 'Mood' });
  await expect(insight.getByText('Good · 1')).toBeVisible();
  await expect(insight.getByText('Needs a value')).toBeVisible();
  await close(page);
  await nav(page, 'Calendar');
  await page.getByLabel('Calendar view').selectOption('matrix');
  await expect(page.getByRole('link', { name: /Mood.*Jan 3, 2026.*Good/ })).toBeVisible();
  await page.getByRole('link', { name: /Mood.*Jan 2, 2026.*Needs a value/ }).click();
  await page.getByRole('link', { name: 'Edit entry' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Neutral', exact: true }).click();
  await expect(tile(page, 'Mood')).toContainText('Neutral');
});

test('enters measurements including zero and records optional symptom and medication details', async ({ page, context }) => {
  await seed(page);
  const sheet = page.getByRole('dialog');
  await tile(page, 'Sleep duration').getByRole('button', { name: 'Open Sleep duration details' }).click();
  await shot(page, 'sleep-duration');
  await sheet.getByRole('spinbutton', { name: 'Hours' }).fill('7');
  await sheet.getByRole('spinbutton', { name: 'Minutes' }).fill('30');
  await sheet.getByRole('button', { name: 'Save value' }).click();
  await expect(tile(page, 'Sleep duration')).toContainText('7h 30m');
  await tile(page, 'Fasting').getByRole('button', { name: 'Open Fasting details' }).click();
  await shot(page, 'fasting');
  await sheet.getByRole('button', { name: '16 h', exact: true }).click();
  await expect(tile(page, 'Fasting')).toContainText('16h');
  await tile(page, 'Fasting').getByRole('button', { name: 'Open Fasting details' }).click();
  await expect(sheet.getByRole('spinbutton', { name: 'Hours' })).toHaveValue('16');
  await sheet.getByRole('spinbutton', { name: 'Hours' }).fill('15.5');
  await sheet.getByRole('button', { name: 'Save value' }).click();
  await expect(tile(page, 'Fasting')).toContainText('15h 30m');

  const water = tile(page, 'Water intake');
  await expect(water).toHaveAttribute('data-observation', 'missing');
  await water.getByRole('button', { name: 'Open Water intake details' }).click();
  await shot(page, 'water');
  await expect(sheet.getByRole('spinbutton', { name: 'Total (L)' })).toHaveValue('');
  await sheet.getByRole('spinbutton', { name: 'Total (L)' }).fill('0');
  await sheet.getByRole('button', { name: 'Save total' }).click();
  await expect(water).toContainText('0 L');
  await sheet.getByRole('button', { name: '+500 ml' }).click();
  await expect(sheet.getByRole('spinbutton', { name: 'Total (L)' })).toHaveValue('0.5');
  await sheet.getByRole('button', { name: '+1 L' }).click();
  await expect(water).toContainText('1.5 L');
  await close(page);

  for (const name of ['Fruit', 'Headache', 'Pain medication']) {
    await tile(page, name).getByRole('button', { name: 'Yes: ' + name }).click();
    await expect(tile(page, name)).toHaveAttribute('data-observation', 'positive');
  }
  await page.getByRole('button', { name: 'Details for Headache' }).click();
  await sheet.getByRole('button', { name: 'Edit details' }).click();
  await sheet.getByLabel('Severity').selectOption({ label: 'Moderate' });
  await shot(page, 'headache');
  await sheet.getByRole('button', { name: 'Save observation' }).click();
  await expect(tile(page, 'Headache')).toContainText('Moderate');
  await close(page);
  await page.getByRole('button', { name: 'Details for Pain medication' }).click();
  await sheet.getByRole('button', { name: 'Add intake' }).click();
  await sheet.getByLabel('Medication or supplement name (optional)').fill('Example medicine');
  await shot(page, 'medication');
  await sheet.getByRole('button', { name: 'Save event' }).click();
  await expect(sheet.getByText('Example medicine')).toBeVisible();
  await close(page);

  await nav(page, 'Settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await page.getByRole('checkbox', { name: 'Show advanced controls' }).check();
  await nav(page, 'Today');
  await tile(page, 'Mood').getByRole('button', { name: 'Details for Mood' }).click();
  await expect(sheet.getByRole('button', { name: 'Yes', exact: true })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Very good', exact: true }).click();
  await expect(tile(page,'Mood').getByRole('button',{name:'Very good',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration?.active?.state === 'activated';
  }, undefined, { timeout: 15_000 });
  await context.setOffline(true);
  const offline = await context.newPage();
  const response = await offline.goto(page.url());
  expect(response?.fromServiceWorker()).toBe(true);
  await offline.reload();
  await expect(tile(offline, 'Water intake')).toContainText('1.5 L');
  await expect(tile(offline, 'Mood')).toContainText('Very good');
});

test('custom rating labels and quantity units persist without reinterpreting earlier entries', async ({ page }) => {
  await seed(page);
  await nav(page, 'Settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await page.getByRole('button', { name: 'Create custom tracker' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill('Focus');
  await dialog.getByLabel('Tracking type').selectOption('rating');
  await dialog.getByLabel('Scale labels (one per line)').fill('Scattered\nSteady\nDeep');
  await dialog.getByRole('button', { name: 'Save tracker' }).click();
  await page.getByRole('button', { name: 'Create custom tracker' }).click();
  await dialog.getByLabel('Name', { exact: true }).fill('Distance');
  await dialog.getByLabel('Tracking type').selectOption('quantity');
  await dialog.getByLabel('Default unit',{exact:true}).fill('km');
  await dialog.getByRole('button', { name: 'Save tracker' }).click();
  await nav(page, 'Today');
  await page.getByRole('button', { name: 'Open Focus details' }).click();
  await dialog.getByRole('button', { name: 'Deep', exact: true }).click();
  await expect(tile(page, 'Focus')).toContainText('Deep');
  await page.getByRole('button', { name: 'Open Distance details' }).click();
  await dialog.getByRole('spinbutton', { name: 'Value' }).fill('25');
  await expect(dialog.getByLabel('Unit', { exact: true })).toHaveValue('km');
  await dialog.getByRole('button', { name: 'Save value' }).click();
  await expect(tile(page, 'Distance')).toContainText('25 km');
  await nav(page, 'Settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await page.getByRole('button', { name: 'Actions for Focus' }).click();
  await page.getByRole('button', { name: 'Edit Focus' }).click();
  await expect(dialog.getByLabel('Scale labels (one per line)')).toBeDisabled();
});


test('offers challenge links for compatible tracker types and measurement units', async ({ page }) => {
  await seed(page);
  await nav(page, 'Settings');
  await page.getByRole('link', { name: 'Challenges', exact: true }).first().click();
  await page.getByRole('button', { name: 'New challenge' }).click();
  await page.getByRole('button', { name: 'Custom challenge' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill('Water total');
  await dialog.getByText('Advanced settings', { exact: true }).click();
  await dialog.getByLabel('Challenge type').selectOption('quantity');
  await dialog.getByLabel('How to count progress').selectOption('tracker');
  const tracker = dialog.getByRole('combobox', { name: 'Linked tracker' });
  await expect(tracker.locator('option[value="lifestyle:mood"]')).toHaveCount(0);
  await expect(tracker.locator('option[value="symptoms:headache"]')).toHaveCount(0);
  await tracker.selectOption('lifestyle:water-intake');
  await dialog.getByRole('spinbutton', { name: 'Target per period' }).fill('2');
  await dialog.getByLabel('Unit', { exact: true }).fill('km');
  await dialog.getByRole('button', { name: 'Save challenge' }).click();
  await expect(dialog.getByRole('alert')).toContainText('compatible with Water intake');
  await dialog.getByLabel('Unit', { exact: true }).fill('ml');
  await dialog.getByRole('spinbutton', { name: 'Target per period' }).fill('2000');
  await dialog.getByRole('button', { name: 'Save challenge' }).click();
  await expect(tile(page, 'Water total')).toBeVisible();
});

test('keeps measured water available when quantity shortcuts are hidden', async ({ page }) => {
  await seed(page);
  await nav(page, 'Settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await page.getByRole('button', { name: 'Actions for Water intake' }).click();
  await page.getByRole('button', { name: 'Edit Water intake' }).click();
  await page.getByLabel('Hide water quantity shortcuts in advanced mode').check();
  await page.getByRole('button', { name: 'Save tracker' }).click();
  await nav(page, 'Today');
  await page.getByRole('button', { name: 'Open Water intake details' }).click();
  await page.getByRole('button', { name: '+500 ml' }).click();
  await close(page);
  await page.reload();
  await expect(tile(page, 'Water intake')).toContainText('0.5 L');
  await expect(page.getByRole('button', { name: /Drank enough/ })).toHaveCount(0);
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect(tile(page, 'Water intake')).toContainText('0.5 L');
});
