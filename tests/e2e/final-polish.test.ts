import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 715 }, timezoneId: 'Europe/Berlin', locale: 'en-GB' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();

for (const scheme of ['light', 'dark'] as const) {
  test('keeps focus, position and typography across consecutive catalogue changes in ' + scheme, async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('settings/');
    const home = page.locator('.settings-home');
    await expect(home.getByRole('link', { name: /My trackers/ })).toBeVisible();
    await expect(home.getByRole('link', { name: 'Data & backups' })).toBeVisible();
    await expect(page.locator('#catalogue')).toHaveCount(0);
    await expect(page.getByLabel('Show advanced controls')).toHaveCount(0);
    const plant = home.getByLabel('Show plant logging');
    const off = await plant.evaluate(el => getComputedStyle(el).backgroundColor);
    const channels = off.match(/\d+/g);
    expect(channels).toHaveLength(3);
    expect(new Set(channels).size).toBe(1);
    await plant.check();
    await expect(plant).toBeChecked();
    const on = await plant.evaluate(el => getComputedStyle(el).backgroundColor);
    expect(on).not.toEqual(off);
    await home.getByRole('link', { name: /My trackers/ }).click();
    await expect(page.getByLabel('Show advanced controls')).toBeVisible();
    await expect(page.locator('.settings-home')).toHaveCount(0);
    const catalogue = page.locator('#catalogue');
    for (const category of ['Food & Drinks', 'Travel']) {
      const group = catalogue.locator('details').filter({ hasText: category });
      await group.locator('summary').click();
      const controls = group.locator('.catalogue-choice');
      await controls.nth(1).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const snapshot = () => controls.evaluateAll(items => items.map(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return [el.textContent, x, y, width, height, style.fontWeight, style.fontSize, window.scrollY];
      }));
      const original = await snapshot();
      for (const i of [0, 1, 2, 1, 0, 2]) {
        const row = controls.nth(i);
        const turnOn = await row.getAttribute('aria-pressed') === 'false';
        const rail = row.locator('.tracker-switch');
        const knob = () => rail.evaluate(el => getComputedStyle(el, '::before').transform);
        const before = await knob();
        await row.focus();
        await page.keyboard.press('Space');
        await expect(row).toHaveAttribute('aria-pressed', String(turnOn));
        await expect(row).toBeFocused();
        await expect(rail).toHaveCSS('background-color', turnOn ? on : off);
        expect(await knob()).not.toBe(before);
        expect(await snapshot()).toEqual(original);
      }
    }
    await expect(catalogue.locator('details[open]')).toHaveCount(2);
  });
}

test('confirms linked tracker activation only on save and reverses the alcohol-free entry', async ({ page }) => {
  await page.goto('challenges/');
  const create = async () => {
    const picker = page.getByRole('dialog', { name: 'New challenge', exact: true });
    await expect(async () => {
      if (!await picker.isVisible()) await button(page, 'New challenge').click();
      await expect(picker.getByRole('button', { name: /^Alcohol-free days/ })).toBeVisible();
    }).toPass({ timeout: 15_000 });
    await picker.getByRole('button', { name: /^Alcohol-free days/ }).click();
    await expect(page.getByText('Starting this challenge also enables its required journal tracker.', { exact: true })).toBeVisible();
  };
  await create();
  await button(page, 'Cancel').click();
  await create();
  await button(page, 'Start challenge').click();
  await button(page, 'Met: Alcohol-free days').click();
  await expect(button(page, 'Met: Alcohol-free days')).toHaveAttribute('aria-pressed','true');
  await nav(page, 'Today');
  await expect(button(page, 'No: Alcohol')).toHaveAttribute('aria-pressed', 'true');
  await nav(page, 'Challenges');
  await button(page, 'Met: Alcohol-free days').click();
  await expect(button(page, 'Met: Alcohol-free days')).toBeVisible();
  await nav(page, 'Today');
  await expect(button(page, 'No: Alcohol')).toHaveAttribute('aria-pressed', 'false');
  await nav(page, 'Settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await page.getByRole('searchbox').fill('Alcohol');
  await expect(button(page, 'Alcohol')).toHaveAttribute('aria-pressed', 'true');
});

test('journal controls stay above Undo and navigation on a small phone, date follows locale', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T12:00:00Z'));
  await page.goto('./');
  const interest = button(page, 'Food & Drinks');
  await interest.click();
  await expect(interest.locator('.interest-mark svg')).toBeVisible();
  await expect(interest).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Get started').click();
  await expect(page.locator('.date-line')).toContainText('Dec 16, 2026');
  await page.setViewportSize({ width: 320, height: 470 });
  await button(page, 'No: Fruit').click();
  await expect(button(page, 'Undo')).toBeVisible();
  const surface = page.locator('.journal-surface');
  await surface.evaluate(el => { el.scrollTop = el.scrollHeight; });
  const note = button(page, 'Add note');
  await note.scrollIntoViewIfNeeded();
  await expect(note).toBeInViewport({ ratio: 1 });
  const rect = async (target: typeof surface) => (await target.boundingBox())!;
  const journal = await rect(surface), undo = await rect(page.locator('.undo-bar'));
  const navigation = await rect(page.getByRole('navigation'));
  expect(undo.height).toBeGreaterThan(0);
  expect(undo.y + undo.height).toBeLessThanOrEqual(navigation.y);
  await button(page, 'Undo').click();
  await expect(button(page, 'No: Fruit')).toHaveAttribute('aria-pressed', 'false');
  await page.setViewportSize({ width: 1440, height: 900 });
  const date = await rect(page.locator('.date-line button').first());
  expect((await rect(button(page, 'Previous day'))).x - date.x - date.width).toBeLessThan(30);
});

test('measured water remains date-specific without an undefined target', async ({ page }) => {
  await page.goto('settings/#trackers');
  await page.getByRole('searchbox').fill('Water intake');
  await button(page, 'Water intake').click();
  await page.getByRole('dialog').getByLabel('Recording mode').selectOption('amount');
  await page.getByRole('dialog').getByRole('button', { name: 'Save tracker' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await nav(page, 'Today');
  await button(page, 'Previous day').click();
  await button(page, 'Open Water intake details').click();
  await expect(page.getByLabel('Total (L)')).toHaveValue('');
  await button(page, '+500 ml').click();
  await expect(page.getByLabel('Total (L)')).toHaveValue('0.5');
  await button(page, 'Close dialog').click();
  await expect(page.getByRole('article', { name: 'Water intake' })).toContainText('0.5 L');
  await expect(page.getByRole('button', { name: /Drank enough/ })).toHaveCount(0);
  await button(page, 'Today').click();
  await expect(page.getByRole('article', { name: 'Water intake' })).toHaveAttribute('data-observation', 'missing');
});

test('the Today catalogue keeps the same rows while switching several trackers', async ({ page }) => {
  await page.goto('./');
  await button(page, 'Get started').click();
  await button(page, 'Add tracker').click();
  await button(page, 'Full catalogue').click();
  const picker = page.getByRole('dialog');
  const controls = picker.locator('.catalogue-choice');
  await controls.nth(20).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const positions = () => controls.evaluateAll(items => items.map(el => [el.textContent, el.getBoundingClientRect().top]));
  const before = await positions();
  for (const index of [20, 21, 22, 21, 20, 22]) {
    const row = controls.nth(index);
    const enabled = await row.getAttribute('aria-pressed') === 'true';
    await row.press('Space');
    await expect(row).toHaveAttribute('aria-pressed', String(!enabled));
    await expect(row).toBeFocused();
    expect(await positions()).toEqual(before);
  }
});
