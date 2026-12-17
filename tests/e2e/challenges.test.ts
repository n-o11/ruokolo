import { expect, test, type Page } from '@playwright/test';

test.use({ timezoneId: 'Europe/Berlin' });
const output = 'test-results/challenges';

async function shot(page: Page, name: string) {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: output + '/' + name + '-' + scheme + '.png', animations: 'disabled' });
  }
}

async function start(page: Page) {
  await page.clock.setFixedTime(new Date('2025-01-08T12:00:00Z'));
  await page.goto('challenges/');
  await expect(page.getByRole('heading', { name: 'No active challenges' })).toBeVisible();
}

function card(page: Page, name: string) {
  return page.getByRole('article', { name, exact: true });
}

function dialog(page: Page) {
  return page.getByRole('dialog');
}

async function navigate(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name, exact: true }).click();
}

async function createTemplate(page: Page, name: string, startDate?: string) {
  await page.getByRole('button', { name: 'New challenge', exact: true }).click();
  if (name !== '30 Plants per Week') await dialog(page).getByText('More challenges').click();
  await page.getByRole('button', { name: new RegExp('^' + name) }).click();
  if (startDate) {
    await dialog(page).getByLabel('Start date', { exact: true }).fill(startDate);
  }
  await dialog(page).getByRole('button', { name: 'Start challenge' }).click();
  await expect(card(page, name)).toBeVisible();
}

test('creates a retrospective manual challenge and keeps historical rules after editing and archiving', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await start(page);
  await page.getByRole('button', { name: 'New challenge' }).click();
  await page.getByRole('button', { name: 'Custom challenge' }).click();
  await dialog(page).getByLabel('Name', { exact: true }).fill('Morning pages');
  await dialog(page).getByRole('combobox', { name: 'Schedule', exact: true }).selectOption('week');
  await dialog(page).getByRole('button', { name: 'Days per week' }).click();
  await dialog(page).getByText('Advanced settings', { exact: true }).click();
  await dialog(page).getByRole('checkbox', { name: 'Show on Today' }).check();
  await dialog(page).getByLabel('Description').fill('Write in my personal journal.');
  await dialog(page).getByLabel('Start date', { exact: true }).fill('2024-12-30');
  await dialog(page).getByRole('spinbutton', { name: 'Target per period' }).fill('1');
  await dialog(page).getByRole('combobox', { name: 'Visualisation' }).selectOption('calendar');
  await dialog(page).getByRole('combobox', { name: 'Symbol' }).selectOption('pen');
  await shot(page, 'custom-creation');
  await dialog(page).getByRole('button', { name: 'Save challenge' }).click();
  const goal = card(page, 'Morning pages');
  await expect(goal).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await goal.locator('.challenge-heading h2 button').click();
  await goal.getByText('Challenge history', { exact: true }).click();
  const prior = goal.getByRole('button', { name: /Dec 30, 2024.*Jan 5, 2025/ });
  await prior.click();
  await goal.getByRole('button', { name: /Jan 3, 2025.*Not recorded/ }).click();
  await expect(goal.locator('.challenge-numbers')).toContainText('1 / 1');
  await goal.locator('.challenge-menu summary').click();
  await goal.getByRole('button', { name: 'Edit Morning pages' }).click();
  await dialog(page).getByText('Advanced settings', { exact: true }).click();
  await dialog(page).getByRole('spinbutton', { name: 'Target per period' }).fill('3');
  await dialog(page).getByRole('button', { name: 'Save challenge' }).click();
  await expect(goal.locator('.challenge-details')).toBeVisible();
  await expect(goal.getByText(/Next change takes effect Jan 13, 2025/)).toBeVisible();
  await expect(prior).toContainText('1 / 1');
  await goal.locator('.challenge-menu summary').click();
  await goal.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Paused', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await goal.locator('.challenge-heading h2 button').click();
  await goal.locator('.challenge-menu summary').click();
  await expect(goal.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await goal.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  await goal.locator('.challenge-heading h2 button').click();
  await goal.locator('.challenge-menu summary').click();
  await expect(goal.getByRole('button', { name: 'Restore', exact: true })).toBeVisible();
  await goal.getByRole('button', { name: 'Restore', exact: true }).click();
  await page.getByRole('button', { name: 'Active', exact: true }).click();
  await expect(goal).toBeVisible();
  await page.reload();
  await expect(goal).toBeVisible();
  await goal.locator('.challenge-heading h2 button').click();
  await goal.getByText('Challenge history', { exact: true }).click();
  await prior.click();
  await expect(goal.locator('.challenge-numbers')).toContainText('1 / 1');
  await goal.getByRole('button', { name: /Jan 3, 2025.*Recorded toward target/ }).click();
  await expect(goal.locator('.challenge-numbers')).toContainText('0 / 1');
  await expect(goal.locator('.challenge-numbers')).toContainText('Insufficient data');
  await navigate(page, 'Today');
  await expect(page.locator('main h1')).toHaveText(/Welcome to Ruokolo|Today/);
  if(await page.getByRole('button', { name: 'Get started' }).count()) await page.getByRole('button', { name: 'Get started' }).click();
  const shortcut = page.getByRole('region', { name: 'Daily challenges' });
  await shortcut.getByRole('button', { name: 'Record progress: Morning pages' }).click();
  await expect(shortcut.getByRole('button', { name: 'Undo progress: Morning pages' })).toBeVisible();
  await shortcut.getByRole('button', { name: 'Undo progress: Morning pages' }).click();
  await expect(shortcut.getByRole('button', { name: 'Record progress: Morning pages' })).toBeVisible();
  await shortcut.getByRole('button', { name: 'Challenge details: Morning pages' }).click();
  await dialog(page).getByRole('button', { name: 'Save progress' }).click();
  await expect(shortcut.getByRole('button', { name: 'Undo progress: Morning pages' })).toBeVisible();
  await shortcut.getByRole('button', { name: 'Challenge details: Morning pages' }).click();
  await dialog(page).getByRole('button', { name: 'Clear entry' }).click();
  await expect(shortcut.getByRole('button', { name: 'Record progress: Morning pages' })).toBeVisible();
});

async function seedJournal(page: Page) {
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('eatpattern');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(['trackers', 'dailyObservations', 'logEntries'], 'readwrite');
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
        const trackers = transaction.objectStore('trackers');
        const vegan = 'abstinence:vegan-day';
        for (const id of [vegan, 'meals:eating-out', 'food:legumes', 'food:fruit']) {
          const request = trackers.get(id);
          request.onsuccess = () => trackers.put({ ...request.result, enabled: true });
        }
        const observations = transaction.objectStore('dailyObservations');
        for (const day of ['2025-01-02', '2025-01-03', '2025-01-07', '2025-01-08']) {
          observations.put({ date: day, trackerId: vegan, state: 'positive' });
        }
        observations.put({ date: '2025-01-08', trackerId: 'food:fruit', state: 'positive' });
        const events = transaction.objectStore('logEntries');
        events.put({ id: 'dairy', date: '2025-01-03', trackerId: 'food:dairy', state: 'positive' });
        events.put({ id: 'takeout', date: '2025-01-08', trackerId: 'meals:eating-out', state: 'positive', meal: { ingredients: 'unknown' } });
        events.put({ id: 'past-oats', date: '2025-01-02', trackerId: 'food:whole-grains', state: 'positive', plantIds: ['plant:oats'] });
      });
    } finally { database.close(); }
  });
  await page.reload();
}

async function openTracker(page: Page, name: string) {
  await page.getByRole('article', { name, exact: true }).getByRole('button', { name: 'Details for ' + name }).click();
  await expect(dialog(page)).toBeVisible();
}

test('updates plant and vegan challenges from journal entries and captures the challenge views', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  await start(page);
  await seedJournal(page);
  await page.getByRole('button', { name: 'New challenge', exact: true }).click();
  await dialog(page).getByText('More challenges').click();
  await expect(page.getByRole('heading', { name: 'Food & dietary patterns' })).toBeVisible();
  await shot(page, 'template-library');
  await dialog(page).getByRole('button', { name: 'Close dialog' }).click();
  await createTemplate(page, '30 Plants per Week', '2024-12-30');
  await createTemplate(page, 'One Vegan Day per Week', '2024-12-30');
  const plants = card(page, '30 Plants per Week');
  const vegan = card(page, 'One Vegan Day per Week');
  await expect(plants.locator('.challenge-numbers')).toContainText('0 / 30');
  await expect(vegan.locator('.challenge-numbers')).toContainText('1 / 1');
  await vegan.locator('.challenge-heading h2 button').click();
  await expect(vegan.locator('.vegan-week li')).toHaveCount(7);
  await expect(vegan.locator('.vegan-week [data-state="future"]')).toHaveCount(4);

  await expect(vegan.getByText('2 confirmed vegan days across weekly periods', { exact: false })).toBeVisible();
  await vegan.locator('.challenge-heading h2 button').click();

  await navigate(page, 'Today');
  await openTracker(page, 'Restaurant, takeaway & delivery');
  await dialog(page).getByRole('button', { name: 'Add event' }).click();
  await dialog(page).getByLabel('Meal or ingredient name').fill('Oat bowl with tofu and sorrel');
  await dialog(page).getByLabel('Ingredient knowledge').selectOption('partial');
  for (const [query, plant] of [['oatmeal', 'Oats'], ['tofu', 'Soy']]) {
    await dialog(page).getByRole('searchbox', { name: 'Search plants' }).fill(query);
    await dialog(page).getByRole('button', { name: 'Add plant ' + plant, exact: true }).click();
  }
  await dialog(page).getByText('Manage names', { exact: true }).click();
  await dialog(page).getByLabel('Custom plant name').fill('Wood sorrel');
  await dialog(page).getByRole('combobox', { name: 'Plant category' }).selectOption('Herbs');
  await dialog(page).getByRole('button', { name: 'Add custom plant' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Remove plant Wood sorrel' })).toBeVisible();
  await dialog(page).getByLabel('Alias', { exact: true }).fill('Garden sorrel');
  await dialog(page).getByRole('combobox', { name: 'Canonical plant' }).selectOption({ label: 'Wood sorrel' });
  await dialog(page).getByRole('button', { name: 'Map alias' }).click();
  await expect(dialog(page).getByText('Alias saved.', { exact: true })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Remove plant Wood sorrel' }).click();
  await dialog(page).getByRole('searchbox', { name: 'Search plants' }).fill('Garden sorrel');
  await dialog(page).getByRole('button', { name: 'Add plant Wood sorrel', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Save event' }).click();
  await expect(dialog(page).getByText('Oat bowl with tofu and sorrel', { exact: true })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Close dialog' }).click();

  await openTracker(page, 'Legumes');
  await dialog(page).getByRole('button', { name: 'Add food event' }).click();
  await dialog(page).getByLabel('Food or ingredient', { exact: true }).fill('Soy milk');
  await dialog(page).getByRole('button', { name: 'Add plant Soy', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Save event' }).click();
  await expect(dialog(page).getByText('Soy milk', { exact: true })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Close dialog' }).click();

  await expect(page.locator('.plant-launch[aria-label="Plant challenge"]')).toContainText('3 / 30');
  await expect(page.locator('.plant-summary')).toHaveCount(0);
  await navigate(page, 'Challenges');
  await expect(plants.locator('.lifetime')).toContainText('Lifetime · 3 plants');
  await expect(plants.locator('.challenge-numbers')).toContainText('3 / 30');
  await plants.locator('.challenge-heading h2 button').click();
  await expect(plants.getByText(/Soy · Legumes · 2 entries/)).toBeVisible();
  await expect(plants.getByText(/Weekly average: 1/)).toBeVisible();
  await expect(vegan.locator('.challenge-numbers')).toContainText('1 / 1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  await plants.locator('.challenge-heading h2 button').click();
  await shot(page, 'active-challenges');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: 'test-results/settings-and-install/challenges-' + scheme + '.png', animations: 'disabled' });
  }
  await page.setViewportSize({ width: 390, height: 1020 });
  await plants.locator('.challenge-heading h2 button').click();
  await plants.getByText(/Soy · Legumes · 2 entries/).click();
  await expect(plants.getByRole('link', { name: /Oat bowl with tofu and sorrel/ })).toBeVisible();
  await plants.scrollIntoViewIfNeeded();
  await shot(page, 'plant-diversity');
  await vegan.locator('.challenge-heading h2 button').click();
  await vegan.scrollIntoViewIfNeeded();
  await shot(page, 'recurring-vegan');
  await vegan.getByText('Challenge history', { exact: true }).click();
  await expect(vegan.getByRole('button', { name: /Dec 30, 2024.*Jan 5, 2025/ })).toBeVisible();
  await vegan.scrollIntoViewIfNeeded();
  await shot(page, 'challenge-history');

  await navigate(page, 'Today');
  await openTracker(page, 'Restaurant, takeaway & delivery');
  const meal = dialog(page).getByRole('listitem').filter({ hasText: 'Oat bowl with tofu and sorrel' });
  await meal.getByRole('button', { name: /Remove event/ }).click();
  await expect(meal).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Close dialog' }).click();
  await navigate(page, 'Challenges');
  await expect(plants.locator('.challenge-numbers')).toContainText('1 / 30');
  await expect(vegan.locator('.challenge-numbers')).toContainText('1 / 1');
  await page.reload();
  await expect(plants.locator('.challenge-numbers')).toContainText('1 / 30');
  await plants.getByRole('button', { name: 'Add plants' }).click();
  await expect(dialog(page).getByRole('searchbox')).toBeVisible();
  await dialog(page).getByRole('searchbox', { name: 'Search plants' }).fill('basil');
  await dialog(page).getByRole('button', { name: 'Favourite plant Basil', exact: true }).click();
  await expect(dialog(page).getByRole('button', { name: 'Favourite plant Basil', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dialog(page).getByRole('searchbox', { name: 'Search plants' }).clear();
  await dialog(page).getByRole('button', { name: 'Select Basil from Favourite plants' }).click();
  await dialog(page).getByRole('button', { name: 'Done' }).click();
  await expect(plants.locator('.challenge-numbers')).toContainText('2 / 30');
  await createTemplate(page, 'Fruit every day');
  const linked = card(page, 'Fruit every day');
  await expect(linked.locator('.challenge-numbers')).toContainText('1 / 7');
  await navigate(page, 'Today');
  await openTracker(page, 'Fruit');
  await dialog(page).getByRole('button', { name: 'No', exact: true }).click();
  await expect(dialog(page).getByRole('button', { name: 'No', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dialog(page).getByRole('button', { name: 'Close dialog' }).click();
  await navigate(page, 'Challenges');
  await expect(linked.locator('.challenge-numbers')).toContainText('0 / 7');
});

test('checks off hidden yoga across views, cancels and confirms deletion', async ({ page }) => {
  await start(page);
  await createTemplate(page, 'Daily yoga');
  const yoga = card(page, 'Daily yoga');
  const yes = yoga.getByRole('button', { name: 'Yes: Yoga' });
  await yes.click();
  await expect(yes).toHaveAttribute('aria-pressed', 'true');
  await expect(yoga.locator('.challenge-numbers')).toContainText('1 day completed');
  await navigate(page, 'Today');
  await expect(page.locator('main h1')).toHaveText(/Welcome to Ruokolo|Today/);
  if(await page.getByRole('button', { name: 'Get started' }).count()) await page.getByRole('button', { name: 'Get started' }).click();
  const journalAnswer = page.getByRole('button', { name: 'Yes: Yoga' });
  await expect(journalAnswer).toHaveAttribute('aria-pressed', 'true');
  await journalAnswer.click();
  await expect(journalAnswer).toHaveAttribute('aria-pressed', 'false');
  await navigate(page, 'Challenges');
  await expect(yes).toHaveAttribute('aria-pressed', 'false');
  await expect(yoga.locator('.challenge-numbers')).toContainText('0 days completed');
  await yoga.locator('.challenge-heading h2 button').click();
  await yoga.getByRole('link', { name: 'Open Yoga in journal' }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Yes: Yoga' }).click();
  await dialog(page).getByRole('button', { name: 'Close dialog' }).click();
  await navigate(page, 'Challenges');
  await expect(yes).toHaveAttribute('aria-pressed', 'true');
  await expect(yoga.locator('.challenge-numbers')).toContainText('1 day completed');
  await yoga.locator('.challenge-heading h2 button').click();
  for (const accept of [false, true]) {
    await yoga.locator('.challenge-menu summary').click();
    page.once('dialog', dialog => accept ? dialog.accept() : dialog.dismiss());
    await yoga.getByRole('button', { name: 'Delete' }).click();
    await expect(yoga).toHaveCount(accept ? 0 : 1);
  }
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No active challenges' })).toBeVisible();
});

test('corrects the active weekly start and checks off a snack-free day', async ({ page }) => {
  await start(page);
  await createTemplate(page, 'Snack-free days');
  const goal = card(page, 'Snack-free days');
  await goal.locator('.challenge-heading h2 button').click();
  await goal.locator('.challenge-menu summary').click();
  await goal.getByRole('button', { name: 'Edit Snack-free days' }).click();
  await dialog(page).getByText('Advanced settings', { exact: true }).click();
  await dialog(page).getByRole('combobox', { name: 'Schedule', exact: true }).selectOption('week');
  await dialog(page).getByLabel('Start date', { exact: true }).fill('2025-01-07');
  await dialog(page).getByRole('button', { name: 'Save challenge' }).click();
  await expect(goal.locator('.challenge-period')).toContainText('Jan 7, 2025');
  await goal.getByText('Complete today').click();
  await expect(goal.locator('.challenge-numbers')).toContainText('1 / 6');
  await goal.getByText('Undo today').click();
  await expect(goal.locator('.challenge-numbers')).toContainText('0 / 6');
});
