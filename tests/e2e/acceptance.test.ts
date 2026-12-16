import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Berlin', colorScheme: 'light' });

async function capture(page: Page, browser: string, name: string) {
  await page.screenshot({ path: 'test-results/acceptance/' + browser + '-' + name + '.png', animations: 'disabled' });
}

async function start(page: Page, template: string) {
  await page.getByRole('button', { name: 'New challenge', exact: true }).click();
  await page.getByText('More challenges', { exact: true }).click();
  await page.getByRole('button', { name: new RegExp('^' + template) }).click();
}

test('seven consecutive days across Monday, calendar weeks and ongoing habits', async ({ page, browserName }) => {
  await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
  await page.goto('challenges/');
  await expect(page.getByRole('heading', { name: 'No active challenges' })).toBeVisible();
  await start(page, 'Snack-free days');
  const dialog = page.getByRole('dialog');
  const schedule = dialog.getByRole('combobox', { name: 'Schedule', exact: true });
  const date = dialog.getByLabel('Start date', { exact: true });
  const submit = dialog.getByRole('button', { name: 'Start challenge' });
  await expect(schedule).toHaveValue('fixed');
  await expect(date).toHaveValue('2026-12-12');
  await expect(dialog.getByLabel('Duration (days)')).toHaveValue('7');
  await expect(dialog.locator('.schedule-summary')).toContainText(/Dec 12, 2026.*Dec 18, 2026.*7 days/);
  await capture(page, browserName, 'creation');
  await submit.click();
  const snack = page.getByRole('article', { name: 'Snack-free days' });
  const progress = snack.locator('.challenge-numbers');
  await expect(progress).toContainText('0 / 7');
  await expect(snack.locator('.challenge-period')).toHaveText(/Dec 12, 2026.*Dec 18, 2026/);
  await expect(snack.locator('.challenge-history')).toHaveCount(0);
  await snack.getByText('Complete today').click();
  await expect(progress).toContainText('1 / 7');
  await snack.getByText('Undo today').click();
  await expect(progress).toContainText('0 / 7');
  await snack.getByRole('heading').click();
  for (const [startDate, last] of [['2026-12-11', 'Dec 17'], ['2026-12-12', 'Dec 18']]) {
    await snack.locator('.challenge-menu summary').click();
    await snack.getByText('Edit', { exact: true }).click();
    await date.fill(startDate);
    await dialog.getByText('Save challenge').click();
    await expect(snack.locator('.challenge-period')).toContainText(last);
    await expect(progress).toContainText('0 / 7');
    await expect(snack).not.toContainText(/Updated rules|Next change/);
  }
  await start(page, 'Daily yoga');
  await expect(schedule).toHaveValue('ongoing');
  await expect(date).toHaveValue('2026-12-12');
  await schedule.selectOption('week');
  await date.fill('2026-12-07');
  await submit.click();
  const yoga = page.getByRole('article', { name: 'Daily yoga' });
  await expect(yoga.locator('.challenge-period')).toContainText(/Dec 7, 2026.*Dec 13, 2026/);
  await yoga.getByRole('button', { name: 'Yes: Yoga' }).click();
  await expect(yoga.locator('.lifetime')).toContainText('Lifetime · 1 day');
  await start(page, 'Writing');
  await schedule.selectOption('ongoing');
  await date.fill('2026-12-12');
  await submit.click();
  const writing = page.getByRole('article', { name: 'Writing' });
  await expect(writing.locator('.challenge-period')).toContainText('Since Dec 12, 2026');
  await writing.getByText('Complete today').click();
  await expect(writing.getByText('Undo today')).toBeVisible();
  await page.reload();
  await expect(snack.getByText('Complete today')).toBeVisible();
  for (const width of [320, 390, 1152]) {
    await page.setViewportSize({ width, height: width === 1152 ? 600 : 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width !== 320) await capture(page, browserName, 'cards-' + width);
  }
  await snack.getByText('Complete today').click();
  await expect(progress).toContainText('1 / 7');
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'));
  await page.reload();
  await expect(progress).toContainText('1 / 7');
  await expect(yoga.locator('.challenge-period')).toHaveText(/Dec 14, 2026.*Dec 20, 2026/);
  await expect(yoga.locator('.challenge-numbers')).toContainText('0 / 7');
  await expect(yoga.locator('.lifetime')).toContainText('Lifetime · 1 day');
  await expect(writing.locator('.challenge-numbers')).toContainText('1 / 3');
  await snack.getByText('Complete today').click();
  await expect(progress).toContainText('2 / 7');
});

test('daily habits accumulate across Mondays while weekly achievements survive edits and reloads', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T12:00:00Z'));
  await page.goto('challenges/');
  await start(page, 'Daily meditation');
  const dialog = page.getByRole('dialog');
  const schedule = dialog.getByRole('combobox', { name: 'Schedule', exact: true });
  await expect(schedule).toHaveValue('ongoing');
  await expect(dialog.getByLabel('Start date')).toHaveValue('2026-12-13');
  await expect(dialog.locator('.schedule-summary')).toContainText('No end date');
  await dialog.getByText('Start challenge').click();
  const habit = page.getByRole('article', { name: 'Daily meditation' });
  await habit.getByRole('button', { name: 'Yes: Meditation' }).click();
  await expect(habit).toContainText('1 day completed');
  await start(page, 'Custom challenge');
  await expect(schedule).toHaveValue('ongoing');
  await dialog.getByLabel('Name', { exact: true }).fill('Weekly stretch');
  await schedule.selectOption('week');
  await dialog.getByRole('button', { name: 'Days per week' }).click();
  await dialog.getByRole('spinbutton', { name: 'Days per week' }).fill('1');
  await dialog.getByText('Save challenge').click();
  const weekly = page.getByRole('article', { name: 'Weekly stretch' });
  await weekly.getByText('Complete today').click();
  await expect(weekly.locator('.challenge-numbers')).toContainText('1 / 1');
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'));
  await page.reload();
  await expect(habit).toContainText('1 day completed');
  await habit.getByRole('button', { name: 'Yes: Meditation' }).click();
  await expect(habit).toContainText('2 days completed');
  await expect(weekly.locator('.challenge-numbers')).toContainText('0 / 1');
  await expect(weekly.locator('.lifetime')).toHaveText('Lifetime · 1 day · 1 weekly target met');
  await weekly.getByText('Complete today').click();
  await weekly.getByRole('heading').click();
  await weekly.locator('.challenge-menu summary').click();
  await weekly.getByRole('button', { name: 'Edit Weekly stretch' }).click();
  await expect(schedule).toHaveValue('week');
  await expect(dialog.getByLabel('Start date')).toHaveValue('2026-12-13');
  await dialog.getByText('Save challenge').click();
  await page.reload();
  await expect(weekly.locator('.lifetime')).toHaveText('Lifetime · 2 days · 2 weekly targets met');
  await weekly.getByRole('heading').click();
  await weekly.getByText('Challenge history').click();
  await expect(weekly.locator('.challenge-history li')).toHaveCount(2);
  await expect(weekly.locator('.challenge-history li').last()).toContainText('Target reached');
  await page.getByRole('navigation').getByText('Today').click();
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page.getByRole('article', { name: 'Meditation' })).toContainText('2 days completed');
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByRole('article', { name: 'Meditation' })).toContainText('1 day completed');
});

test('default water tile completes immediately and still offers measurements', async ({ page, browserName }) => {
  await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
  await page.goto('settings/#trackers');
  const group = page.locator('#catalogue details').filter({ has: page.getByText('Activity & lifestyle', { exact: true }) });
  await group.locator('summary').click();
  for (const name of ['Water intake', 'Yoga']) {
    await group.getByRole('button', { name, exact: true }).click();
  }
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Today' }).click();
  const water = page.getByRole('article', { name: 'Water intake' });
  await expect(water.getByRole('button', { name: 'Yes: Drank enough water' })).toBeVisible();
  await capture(page, browserName, 'water');
  await water.getByRole('button', { name: 'Yes: Drank enough water' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(water.getByRole('button', { name: 'Yes: Drank enough water' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(water.getByRole('button', { name: 'Yes: Drank enough water' })).toHaveAttribute('aria-pressed', 'true');
  await capture(page, browserName, 'water-complete');
  await water.getByRole('button', { name: 'Open Water intake details' }).click();
  await expect(page.getByLabel('Total (L)')).toHaveValue('');
  await page.getByRole('button', { name: '+500 ml' }).click();
  await expect(water).toContainText('0.5 L');
});
