import { expect, test, type Page } from '@playwright/test';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Berlin' });

async function start(page: Page) {
  await page.clock.setFixedTime(new Date('2026-03-30T12:00:00Z'));
  await page.goto('./');
  await page.getByRole('button', { name: 'Skip setup' }).tap();
  await expect(page.locator('.tracker-tile')).toHaveCount(4);
}

async function gesture(page: Page, selector: string, dx: number, dy = 0, mode = 'normal') {
  await page.locator(selector).first().evaluate((el, { dx, dy, mode }) => {
    const x = mode === 'edge' ? 8 : 180;
    const touch = (clientX: number, clientY: number) => ({ identifier: 1, clientX, clientY });
    const dispatch = (name: string, point: ReturnType<typeof touch>, n: number) => {
      const e = new Event(name, { bubbles: true, cancelable: true });
      Object.defineProperties(e, { touches: { value: Array(n).fill(point) }, changedTouches: { value: [point] } });
      el.dispatchEvent(e);
    };
    dispatch('touchstart', touch(x, 210), mode === 'multi' ? 2 : 1);
    dispatch('touchmove', touch(x + dx, 210 + dy), 1);
    if (mode === 'cancel') dispatch('touchcancel', touch(x, 210), 0);
    dispatch('touchend', touch(x + dx, 210 + dy), 0);
  }, { dx, dy, mode });
}

test('day navigation rejects accidental touches and keeps the selected day across input modes', async ({ page, browserName }) => {
  await start(page);
  const date = page.getByLabel('Log date');
  const surface = '.journal-surface';
  for (const [target, dx, dy, mode] of [
    [surface, 155, 0, 'edge'], [surface, 155, 0, 'multi'], [surface, 130, 0, 'cancel'],
    [surface, 23, 0, 'normal'], [surface, 90, 92, 'normal'], [surface, 0, 170, 'normal'],
    ['.tile-name', 150, 0, 'normal'], ['.answer-pair button', 150, 0, 'normal'], [surface, -150, 0, 'normal']
  ] as const) {
    await gesture(page, target, dx, dy, mode);
    await expect(date).toHaveValue('2026-03-30');
  }
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    for (const x of [65, 110, 150, 215, 300]) {
      await cdp.send('Input.dispatchTouchEvent', { type: x === 65 ? 'touchStart' : 'touchMove', touchPoints: [{ x, y: 645 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else await gesture(page, surface, 235);
  await expect(date).toHaveValue('2026-03-29');
  await expect(page.getByRole('heading', { name: 'Past entry' })).toBeVisible();
  await gesture(page, '.tracker-tile', 140);
  await expect(date).toHaveValue('2026-03-28');
  await gesture(page, surface, -100);
  await expect(date).toHaveValue('2026-03-29');
  await page.getByRole('button', { name: 'Previous day' }).press('ArrowLeft');
  await expect(date).toHaveValue('2026-03-28');
  await page.getByRole('button', { name: 'Add note' }).tap();
  await page.getByLabel('Day note', { exact: true }).fill('Week before');
  await gesture(page, surface, 110);
  await expect(date).toHaveValue('2026-03-28');
  await page.getByRole('button', { name: 'Save day note' }).tap();
  await page.getByRole('button', { name: 'Mark reviewed' }).tap();
  await expect(page.getByRole('button', { name: /Reviewed · Reopen/ })).toBeVisible();
  await page.getByRole('button', { name: /^Yes: / }).first().tap();
  await expect(page.locator('.tracker-tile[data-observation="positive"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Today', exact: true }).tap();
  await expect(date).toHaveValue('2026-03-30');
  await expect(page.locator('.tracker-tile[data-observation="positive"]')).toHaveCount(0);
  await expect(page.locator('.day-copy')).toHaveCount(0);
  await date.fill('2026-03-28');
  await expect(page.locator('.day-copy')).toHaveText('Week before');
  await expect(page.locator('.tracker-tile[data-observation="positive"]')).toHaveCount(1);
});

test('logs plants retrospectively, confirms ingredients and returns through filtered history', async ({ page }) => {
  await start(page);
  await page.getByRole('link', { name: 'Settings' }).tap();
  await page.getByLabel('Show plant logging').check();
  await page.getByRole('link', { name: 'Today' }).tap();
  await page.getByRole('button', { name: 'Previous day' }).tap();
  await page.getByRole('button', { name: 'Add plants' }).tap();
  const dialog = page.getByRole('dialog');
  const query = dialog.getByRole('searchbox');
  await expect(dialog.getByLabel('Entry date')).toHaveValue('2026-03-29');
  await gesture(page, '.journal-surface', 110);
  await expect(page.getByLabel('Log date')).toHaveValue('2026-03-29');
  for (const [input, source] of [['avocados','Avocado'], ['maracuja','Passion fruit'], ['mushrooms','Shiitake mushroom'], ['dark chocolate','Cocoa']]) {
    await query.fill(input);
    await dialog.getByRole('button', { name: new RegExp('^Add plant ' + source) }).tap();
    await expect(query).toHaveValue('');
  }
  await query.fill('avocado');
  await expect(dialog.getByRole('button', { name: 'Already added Avocado' })).toBeDisabled();
  await query.fill('couscous');
  await expect(dialog.getByRole('button', { name: 'Add ingredients' })).toBeDisabled();
  await dialog.getByLabel('Wheat', { exact: true }).check();
  await dialog.getByRole('button', { name: 'Add ingredients' }).tap();
  await expect(query).toHaveValue('');
  await dialog.getByRole('button', { name: 'Undo' }).tap();
  await expect(dialog.getByRole('status')).toHaveText('Addition undone.');
  await query.fill('Sunchoke');
  await dialog.getByText('Add “Sunchoke”').tap();
  await expect(dialog.getByLabel('Custom plant name')).toHaveValue('Sunchoke');
  await dialog.getByRole('button', { name: 'Add custom plant' }).tap();
  await expect(query).toHaveValue('');
  await dialog.getByRole('button', { name: 'Done' }).tap();
  await expect(page.getByText('5 logged')).toBeVisible();
  await page.getByRole('button', { name: 'Today', exact: true }).tap();
  await expect(page.getByText('5 logged')).toHaveCount(0);
  await page.getByRole('link', { name: 'Calendar' }).tap();
  await page.getByLabel('Tracker history').selectOption('food:fruit');
  await page.getByRole('link', { name: /Fruit.*Mar 29, 2026.*Yes/ }).tap();
  await expect(page.getByLabel('Log date')).toHaveValue('2026-03-29');
  await expect(page.getByRole('dialog', { name: 'Fruit' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goBack();
  await expect(page.getByLabel('Tracker history')).toHaveValue('food:fruit');
  await page.getByRole('link', { name: /Fruit.*Mar 29, 2026.*Yes/ }).tap();
  await page.getByRole('dialog', { name: 'Fruit' }).waitFor();
  await page.keyboard.press('Escape');
  await gesture(page, '.journal-surface', 110);
  await expect(page.getByLabel('Log date')).toHaveValue('2026-03-28');
  await page.reload();
  await expect(page.getByLabel('Log date')).toHaveValue('2026-03-28');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
