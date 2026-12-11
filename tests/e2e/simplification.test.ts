import { expect, test, type Page } from '@playwright/test';

function nav(page: Page, name: string) {
  return page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name, exact: true }).click();
}

const food = ['Chips & salty snacks', 'Red meat', 'Fruit', 'Vegetables', 'Takeaway/delivery'];

async function enableTrackers(page: Page, group: string, names: readonly string[]) {
  const section = page.locator('#catalogue details').filter({ has: page.getByText(group, { exact: true }) });
  if (await section.getAttribute('open') === null) await section.locator('summary').click();
  for (const name of names) {
    const button = section.getByRole('button', { name, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
}

async function startFood(page: Page, five: boolean) {
  await page.goto('settings/');
  await enableTrackers(page, 'Food & drinks', [
    ...food.slice(0, 4), ...(five ? [] : ['Processed meat', 'Sweets & candy', 'Sugary drinks', 'Alcohol'])
  ]);
  await enableTrackers(page, 'Meal origin & ingredient knowledge', ['Takeaway/delivery', ...(five ? [] : ['Home-cooked meals'])]);
  await nav(page, 'Today');
  await expect(page.locator('.tracker-tile')).toHaveCount(five ? 5 : 10);
}

test('logs five selected foods, reviews only blank foods and preserves data across modes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startFood(page, true);
  for (const name of ['Fruit', 'Vegetables', 'Takeaway/delivery']) {
    await page.getByRole('button', { name: 'Yes: ' + name, exact: true }).click();
  }
  const chips = page.getByRole('article', { name: food[0], exact: true });
  await expect(chips).toHaveAttribute('data-observation', 'missing');
  await page.getByRole('button', { name: 'Dismiss update' }).click();
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  await page.screenshot({ path: 'test-results/daily-journal/today-5.png' });
  await page.getByText('Review day', { exact: true }).click();
  await page.getByRole('button', { name: 'Confirm remaining food' }).click();
  await page.getByRole('button', { name: 'Confirm no remaining food' }).click();
  await expect(chips).toHaveAttribute('data-observation', 'negative');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(chips).toHaveAttribute('data-observation', 'missing');
  for (const advanced of [true, false]) {
    await nav(page, 'Settings');
    await page.getByRole('checkbox', { name: 'Show advanced controls' }).setChecked(advanced);
    await nav(page, 'Today');
    await expect(page.getByRole('article', { name: 'Fruit', exact: true })).toHaveAttribute('data-observation', 'positive');
    await expect(page.locator('.simple-tile')).toHaveCount(advanced ? 0 : 5);
  }
  await nav(page, 'Insights');
  await expect(page.getByRole('article', { name: 'Fruit', exact: true })).toContainText('1 day');
  await nav(page, 'Calendar');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Tracker matrix' }).click();
  const monthly = page.getByRole('region', { name: 'Scrollable tracker matrix' });
  expect(await monthly.evaluate((element) => element.scrollWidth)).toBe(await monthly.evaluate((element) => element.clientWidth));
  const height = await monthly.evaluate((element) => element.clientHeight);
  await page.getByRole('checkbox', { name: 'Compact matrix', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Hide group headings' }).check();
  expect(await monthly.evaluate((element) => element.clientHeight)).toBeLessThan(height);
  await page.getByRole('button', { name: 'Annual overview' }).click();
  await page.getByRole('checkbox', { name: 'Compact annual matrix' }).check();
  await expect(page.locator('.annual-matrix tbody tr')).toHaveCount(12);
});

test('logs symptoms and medication without details', async ({ page }) => {
  await page.goto('settings/');
  await enableTrackers(page, 'Symptoms & wellbeing', ['Headache', 'Fatigue', 'Nausea']);
  await enableTrackers(page, 'Medication & supplements', ['Regular medication']);
  await nav(page, 'Today');
  for (const name of ['Headache', 'Fatigue', 'Nausea', 'Regular medication']) {
    await page.getByRole('button', { name: 'Yes: ' + name, exact: true }).click();
    await expect(page.getByRole('article', { name, exact: true })).toHaveAttribute('data-observation', 'positive');
  }
});

test('logs a mixed plant selection with all food trackers disabled', async ({ page }) => {
  await page.goto('settings/');
  await enableTrackers(page, 'Activity & lifestyle', ['Walking']);
  await page.getByRole('checkbox', { name: /Show plant logging/ }).check();
  await nav(page, 'Today');
  await page.getByRole('button', { name: 'Log plants', exact: true }).click();
  for (const name of ['Oats', 'Banana', 'Apple', 'Carrot']) {
    await page.getByRole('searchbox', { name: 'Search plants' }).fill(name);
    await page.getByRole('button', { name: 'Add plant ' + name, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Save plants' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Log plants', exact: true }).click();
  await page.getByRole('button', { name: 'Select Oats from Recently used plants' }).click();
  await page.getByRole('button', { name: 'Save plants' }).click();
  await page.getByRole('button', { name: 'Details for Plants logged' }).click();
  await expect(page.getByRole('list', { name: 'Saved plant entries' }).getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await nav(page, 'Insights');
  for (const name of ['Fruit', 'Vegetables', 'Whole grains', 'Grains']) {
    const summary = page.getByRole('article', { name, exact: true });
    await expect(summary).toContainText('1 day');
    await summary.getByRole('button', { name: 'Open statistics for ' + name }).click();
    const dialog = page.getByRole('dialog', { name, exact: true });
    await expect(dialog.getByText(/0 individual entries/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Close dialog' }).click();
  }
});

test('starts a manual exercise challenge and records it in one tap', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await nav(page, 'Settings');
  await page.getByRole('link', { name: 'Challenges', exact: true }).click();
  await page.getByRole('button', { name: 'Templates', exact: true }).click();
  await page.getByRole('button', { name: /^Daily exercise/ }).click();
  await page.getByRole('button', { name: 'Start challenge' }).click();
  await nav(page, 'Today');
  await page.getByRole('button', { name: 'Record progress: Daily exercise' }).click();
  await expect(page.getByRole('button', { name: 'Edit progress: Daily exercise' })).toBeVisible();
});

for (const count of [10, 30]) {
  test('captures Today with ' + count + ' selected trackers', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await startFood(page, false);
    if (count === 30) {
      await nav(page, 'Settings');
      for (const [group, names] of [
        ['Symptoms & wellbeing', ['Headache', 'Cough', 'Nausea', 'Fatigue', 'Back pain', 'Bloating', 'Dizziness', 'Runny nose']],
        ['Activity & lifestyle', ['Yoga', 'Workout', 'Walking', 'Cycling', 'Meditation', 'Water intake', 'Sleep duration', 'Sleep quality']],
        ['Medication & supplements', ['Painkillers', 'Regular medication', 'Vitamins', 'Minerals']]
      ] as const) {
        const section = page.locator('#catalogue details').filter({ has: page.getByText(group, { exact: true }) });
        await section.locator('summary').click();
        for (const name of names) await section.getByRole('button', { name, exact: true }).click();
      }
      await nav(page, 'Today');
    }
    await expect(page.locator('.tracker-tile')).toHaveCount(count);
    for (const name of food) await page.getByRole('button', { name: 'Yes: ' + name, exact: true }).click();
    await page.getByRole('button', { name: 'Dismiss update' }).click();
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    if (count === 30) {
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 390, height });
    }
    await page.screenshot({ path: 'test-results/daily-journal/today-' + count + '.png', fullPage: true });
    if (count === 10) {
      for (const name of ['Processed meat', 'Sweets & candy', 'Sugary drinks', 'Home-cooked meals', 'Alcohol']) {
        const button = page.getByRole('button', { name: 'Yes: ' + name, exact: true });
        await expect(button).toBeInViewport();
        await button.click();
      }
      await expect(page.locator('.tracker-tile[data-observation="positive"]')).toHaveCount(10);
    }
  });
}
