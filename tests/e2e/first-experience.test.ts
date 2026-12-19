import { expect, test, type Page } from '@playwright/test';

const primary = (page: Page) => page.getByRole('navigation', { name: 'Primary' });
const nav = (page: Page, name: string) => primary(page).getByRole('link', { name, exact: true }).click();
const interest = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const tiles = (page: Page) => page.locator('.tracker-tile');
const addTracker = async (page: Page) => {
  await page.getByRole('button', { name: 'Day options' }).click();
  await page.getByRole('button', { name: 'Add tracker', exact: true }).click();
};

async function capture(page: Page, name: string) {
  await page.evaluate((scrollTop) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (scrollTop) window.scrollTo(0, 0);
  }, name !== '07-settings');
  if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: 'test-results/first-experience/' + name + '.png', animations: 'disabled' });
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, colorScheme: 'light' });

for (const profile of [
  { id: 'A', interests: ['Food & Drinks'], count: 7 },
  { id: 'B', interests: ['Food & Drinks', 'Sleep & Rest'], count: 8 },
  { id: 'C', interests: ['Food & Drinks', 'Sleep & Rest', 'Physical Activity', 'Travel', 'Digital Habits'], count: 11 }
]) {
  test('starts profile ' + profile.id + ' from one screen and expands through Today', async ({ page }) => {
    await page.goto('./');
    const heading = page.getByRole('heading', { name: 'Welcome to Ruokolo' });
    await expect(heading).toBeVisible();
    await expect(page.getByRole('group', { name: 'Interests' }).getByRole('button')).toHaveCount(11);
    await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible();
    await expect(primary(page).getByRole('link')).toHaveText(['Today', 'Calendar', 'Insights', 'Challenges', 'Settings']);
    if (profile.id === 'A') await capture(page, '01-first-launch');
    for (const name of profile.interests) {
      await interest(page, name).click();
      await expect(interest(page, name)).toHaveAttribute('aria-pressed', 'true');
    }
    if (profile.id === 'B') await capture(page, '02-interest-selection');
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(heading).toHaveCount(0);
    await expect(tiles(page)).toHaveCount(profile.count);
    await expect(page.getByRole('article', { name: 'Other medication' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add plants', exact: true })).toHaveCount(0);
    const fruit = page.getByRole('article', { name: 'Fruit', exact: true });
    await expect(fruit).toHaveAttribute('data-observation', 'missing');
    await fruit.getByRole('button', { name: 'Yes: Fruit' }).click();
    await expect(fruit).toHaveAttribute('data-observation', 'positive');
    await page.getByRole('button', { name: 'Dismiss update' }).click();
    if (profile.id === 'A') await capture(page, '03-minimal-today');
    if (profile.id === 'C') await capture(page, '04-eight-trackers');
    if (profile.id === 'A') {
      await addTracker(page);
      await expect(page.getByRole('heading', { name: 'Suggestions' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Add Yoga' })).toHaveCount(0);
      await capture(page, '06-add-tracker');
      await page.getByRole('button', { name: 'Close dialog' }).click();
    }
    await addTracker(page);
    const picker = page.getByRole('dialog', { name: 'Add tracker' });
    await picker.getByRole('searchbox').fill('Yoga');
    await picker.getByRole('button', { name: 'Add Yoga' }).click();
    await expect(picker.getByRole('status')).toHaveText('Yoga added to Today.');
    await picker.getByRole('button', { name: 'Close dialog' }).click();
    await expect(tiles(page)).toHaveCount(profile.count + 1);
    if (profile.id === 'B') {
      await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Patterns' })).toBeVisible();
    }
    if (profile.id !== 'C') return;
    await addTracker(page);
    await picker.getByLabel('Category').selectOption({ label: 'Food & Drinks' });
    await expect(picker.getByRole('button', { name: 'Add Eggs' })).toBeVisible();
    await expect(picker.getByRole('button', { name: 'Add Other medication' })).toHaveCount(0);
    await picker.getByRole('button', { name: 'Full catalogue' }).click();
    await expect(picker.getByRole('button', { name: 'Add Other medication' })).toBeVisible();
    await picker.getByRole('button', { name: 'Create custom tracker' }).click();
    await picker.getByRole('textbox', { name: 'Name', exact: true }).fill('Synthetic reading');
    await picker.getByRole('button', { name: 'Save tracker' }).click();
    await expect(picker.getByRole('status')).toHaveText('Synthetic reading added to Today.');
    await picker.getByRole('button', { name: 'Close dialog' }).click();
    await nav(page, 'Settings');
    await page.getByRole('link', { name: /My trackers/ }).click();
    await page.getByRole('checkbox', { name: 'Show advanced controls' }).check();
    await nav(page, 'Settings');
    await page.getByLabel('Theme', { exact: true }).selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('link', { name: 'Challenges', exact: true }).click();
    await page.getByRole('button', { name: 'New challenge', exact: true }).click();
    await page.getByRole('button', { name: /^Daily exercise/ }).click();
    await page.getByRole('button', { name: 'Start challenge' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Daily exercise', exact: true })).toBeVisible();
    await nav(page, 'Today');
    await expect(primary(page).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
    await expect(primary(page).getByRole('link')).toHaveCount(5);
    await page.reload();
    const workout = page.getByRole('article', { name: 'Workout', exact: true });
    await expect(workout).not.toContainText('Daily exercise');
    await expect(page.locator('.linked-progress')).toHaveCount(0);
    await expect(workout.getByRole('button', { name: 'No: Workout' })).toBeVisible();
    await expect(page.getByRole('article', { name: 'Daily exercise', exact: true })).toHaveCount(0);
    await expect(tiles(page)).toHaveCount(13);
    await expect(fruit).toHaveAttribute('data-observation', 'positive');
    await expect(primary(page).getByRole('link', { name: 'Challenges' })).toBeVisible();
    await expect(page.getByRole('article', { name: 'Synthetic reading' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await capture(page, '12-modern-teal-dark');
    await nav(page, 'Settings');
    await page.getByLabel('Theme', { exact: true }).selectOption('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.locator('#preferences').scrollIntoViewIfNeeded();
    await capture(page, '07-settings');
    await nav(page, 'Today');
    await capture(page, '05-existing-today');
    await nav(page, 'Calendar');
    await capture(page, '08-calendar');
    await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect(page.getByRole('article', { name: 'Fruit', exact: true })).toBeVisible();
    await capture(page, '09-insights');
    await page.getByRole('button', { name: 'Patterns' }).click();
    await capture(page, '10-patterns');
    await nav(page, 'Challenges');
    await expect(page.getByRole('heading', { name: 'Daily exercise', exact: true })).toBeVisible();
    await capture(page, '11-challenges');
    await nav(page, 'Settings');
    await page.getByLabel('Colour palette').selectOption('botanical');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'botanical');
    await nav(page, 'Today');
    await capture(page, '13-botanical');
    await nav(page, 'Settings');
    await page.getByLabel('Colour palette').selectOption('teal');
    await nav(page, 'Today');
    await page.setViewportSize({ width: 1365, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1365);
    await capture(page, '14-desktop-today');
    await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
    await expect(page.getByRole('article', { name: 'Fruit', exact: true })).toBeVisible();
    await capture(page, '15-desktop-insights');
  });
}

test('starts with selected sleep tracker and can activate plant diversity from Settings', async ({ page }) => {
  await page.goto('./');
  await interest(page, 'Sleep & Rest').click();
  await page.getByRole('button', { name: 'Get started' }).click();
  await expect(tiles(page)).toHaveCount(5);
  await expect(page.getByRole('article', { name: 'Sleep duration' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add plants' })).toHaveCount(0);
  await nav(page, 'Settings');
  await page.getByRole('checkbox', { name: /Show plant logging/ }).check();
  await nav(page, 'Today');
  await expect(page.getByRole('button', { name: 'Add plants' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

for (const scheme of ['light', 'dark'] as const) {
  test('Modern Teal meets contrast targets in system ' + scheme, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./');
    await interest(page, 'Food & Drinks').click();
    const contrast = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      function luminance(token: string) {
        probe.style.color = 'var(--' + token + ')';
        const channels = getComputedStyle(probe).color.match(/\d+/g)!.map(Number);
        return channels.reduce((sum, value, i) => {
          const s = value / 255;
          return sum + [0.2126, 0.7152, 0.0722][i] * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
        }, 0);
      }
      function ratio(a: string, b: string) {
        const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (values[0] + 0.05) / (values[1] + 0.05);
      }
      const result = {
        text: Math.min(ratio('text', 'background'), ratio('text', 'surface'), ratio('text', 'selected')),
        secondary: Math.min(ratio('muted', 'background'), ratio('muted', 'surface'), ratio('muted', 'selected')),
        action: ratio('action-text', 'action'),
        focus: Math.min(ratio('accent', 'background'), ratio('accent', 'surface'), ratio('accent', 'selected')),
        field: ratio('field-line', 'surface')
      };
      probe.remove();
      return result;
    });
    for (const metric of ['text', 'secondary', 'action'] as const) expect(contrast[metric], metric).toBeGreaterThanOrEqual(4.5);
    for (const metric of ['focus', 'field'] as const) expect(contrast[metric], metric).toBeGreaterThanOrEqual(3);
  });
}

