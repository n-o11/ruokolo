import { expect, test } from '@playwright/test';

const questions = {
  en: ['Could fast food be causing my breakouts?', 'Could my restless legs at night be related to my alcohol consumption?', 'Could my restless sleep be related to my sugar intake?', 'Could lactose be behind my bloating?', 'Could being more physically active help reduce my headaches?'],
  de: ['Könnte Fast Food meine Pickel verursachen?', 'Könnten meine unruhigen Beine nachts mit meinem Alkoholkonsum zusammenhängen?', 'Könnte mein unruhiger Schlaf mit meinem Zuckerkonsum zusammenhängen?', 'Könnte Laktose hinter meinen Blähungen stecken?', 'Könnte mehr Bewegung dafür sorgen, dass ich seltener Kopfschmerzen habe?']
};

for (const language of ['en', 'de'] as const) test.describe(language,()=>{test.use({locale:language});test('approved introduction and tracker-specific sleep explanation in ' + language, async ({ page }) => {
  await page.setViewportSize({ width: language === 'en' ? 390 : 1440, height: 950 });
  await page.goto('./');
  const why = page.locator('.why-it-matters');
  await why.locator('summary').click();
  await expect(why.locator('li')).toHaveText(questions[language]);
  const de = language === 'de';
  await page.getByRole('button', { name: de ? 'Schlaf & Erholung' : 'Sleep & Rest', exact: true }).click();
  await page.getByRole('button', { name: de ? 'Loslegen' : 'Get started', exact: true }).click();
  await page.getByRole('article', { name: de ? 'Schlafdauer' : 'Sleep duration', exact: true }).locator('.tile-name').click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: de ? 'Warum das wichtig ist' : 'Why this matters', exact: true })).toBeVisible();
  await expect(sheet.locator('.tracker-explanation')).not.toHaveJSProperty('tagName', 'DETAILS');
  await expect(sheet).toContainText(de ? 'Wie lange du schläfst, kann mit deiner Energie, Stimmung und Konzentration am nächsten Tag zusammenhängen. Wenn du deinen Schlaf erfasst, kannst du diese Zusammenhänge untersuchen.' : 'How long you sleep may be related to your energy, mood and concentration the following day. Tracking your sleep can help you explore these connections.');
  await expect(sheet.locator('a[href="https://www.nhlbi.nih.gov/health/sleep/why-sleep-important"]')).toBeVisible();
  await sheet.getByRole('button', { name: de ? 'Dialog schließen' : 'Close dialog' }).click();
  await page.getByRole('navigation').getByRole('link', { name: de ? 'Einstellungen' : 'Settings', exact: true }).click();
  await page.getByRole('link', { name: de ? 'Über Ruokolo' : 'About Ruokolo', exact: true }).click();
  await expect(why.locator('summary')).toHaveCount(0);
  await expect(why.locator('li')).toHaveText(questions[language]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(de ? 1440 : 390);
  if (process.env.CAPTURE_BETA && test.info().project.name === 'chromium') await page.screenshot({ path: `test-results/release-review/${language}-introduction.png` });
});});

test('upgrades the v0.9.2 browser database and preserves retired trackers and journal history', async ({ page }) => {
  // A static same-origin file avoids opening the application before the old database exists.
  await page.goto('LICENSE');
  const before = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('eatpattern', 40); // Dexie schema 4.
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const [name, keyPath] of Object.entries({ trackers: 'id', dailyObservations: ['trackerId', 'date'], logEntries: 'id', settings: 'id', days: 'date', groups: 'id', challenges: 'id', challengeProgress: ['challengeId', 'date'], plants: 'id', plantAliases: 'key', patterns: 'id' })) {
          const store = db.createObjectStore(name, { keyPath });
          if (name === 'trackers') store.createIndex('groupId', 'groupId');
          if (['dailyObservations', 'logEntries'].includes(name)) store.createIndex('date', 'date');
          if (name === 'logEntries') store.createIndex('[trackerId+date]', ['trackerId', 'date']);
          if (name === 'challengeProgress') store.createIndex('challengeId', 'challengeId');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const definitions = [
      { id: 'lifestyle:energy-level', name: 'Energy level', kind: 'rating', groupId: 'lifestyle' },
      { id: 'lifestyle:stress-level', name: 'Stress level', kind: 'rating', groupId: 'lifestyle' },
      { id: 'medication:regular-medication', name: 'Regular medication', kind: 'presence', groupId: 'medication' },
      { id: 'travel:routine-change', name: 'Change in daily routine', kind: 'presence', groupId: 'travel' }
    ].map(row => ({ ...row, order: 0, enabled: true, pinned: false, archived: false }));
    const records = definitions.map((tracker, index) => ({ trackerId: tracker.id, date: '2026-12-16', state: index < 2 ? 'positive' : 'unknown', ...(index < 2 ? { value: { kind: 'number', amount: index + 1, unit: 'score' } } : {}), note: 'Synthetic preserved note' }));
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['trackers', 'dailyObservations', 'settings', 'days'], 'readwrite');
      definitions.forEach(row => tx.objectStore('trackers').put(row));
      records.forEach(row => tx.objectStore('dailyObservations').put(row));
      tx.objectStore('settings').put({ id: 'preferences', theme: 'dark', onboardingComplete: true, language: 'en' });
      tx.objectStore('days').put({ date: '2026-12-16', note: 'Synthetic day note', waterEnough: false });
      tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error);
    });
    database.close();
    return records;
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  const after = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('eatpattern'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const tx = database.transaction(['dailyObservations', 'days'], 'readonly');
    const all = <T>(r: IDBRequest<T>) => new Promise<T>(resolve => { r.onsuccess = () => resolve(r.result); });
    const result = { version: database.version, rows: await all(tx.objectStore('dailyObservations').getAll()), day: await all(tx.objectStore('days').get('2026-12-16')) };
    database.close(); return result;
  });
  expect(after.version).toBe(60);
  for (const old of before) expect(after.rows.find(row => row.trackerId === old.trackerId)).toEqual({ ...old, ...(old.value ? { value: { ...old.value, amount: old.value.amount + 1 } } : {}) });
  expect(after.day).toEqual({ date: '2026-12-16', note: 'Synthetic day note', waterEnough: false });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('article', { name: 'Regular medication', exact: true })).toBeVisible();
});
