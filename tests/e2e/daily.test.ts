import { expect, test, type Page } from '@playwright/test';

test.use({ hasTouch: true });

function tracker(page: Page, name: string) {
  return page.getByRole('article', { name, exact: true });
}

function sheet(page: Page) {
  return page.getByRole('dialog');
}

async function closeSheet(page: Page) {
  await sheet(page).getByRole('button', { name: 'Close dialog' }).click();
}

async function details(page: Page, name: string) {
  await tracker(page, name).getByRole('button', { name: 'Details for ' + name }).click();
  await expect(sheet(page)).toBeVisible();
}

async function enable(page: Page, group: string, names: string[]) {
  for (const name of names) {
    const section = page.locator('#catalogue details').filter({has:page.getByRole('button',{name,exact:true,includeHidden:true})});
    if(await section.getAttribute('open')===null)await section.locator('summary').click();
    const button=section.getByRole('button',{name,exact:true});await button.click();
    if(['Water intake','Walking'].includes(name)){const setup=page.getByRole('dialog',{name,exact:true});if(name==='Water intake')await setup.getByLabel('Recording mode').selectOption('amount');await setup.getByRole('button',{name:'Save tracker'}).click();await expect(setup).toHaveCount(0);}
    await expect(button).toHaveAttribute('aria-pressed','true');
  }
}

async function nav(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name, exact: true }).click();
}

async function actions(page: Page, name: string) {
  await page.getByRole('button', { name: 'Actions for ' + name, exact: true }).click();
}

test('onboards, backdates a touch observation and persists all four states and review', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Welcome to Ruokolo' })).toBeVisible();
  await page.getByRole('button', { name: 'Food & Drinks', exact: true }).click();
  await page.getByRole('button', { name: 'Get started' }).click();
  await expect(tracker(page, 'Fruit')).toBeVisible();
  await expect(tracker(page, 'Eggs')).toHaveCount(0);
  const today = await page.getByLabel('Log date').inputValue();
  await page.getByRole('button', { name: 'Day options' }).click();
  await page.getByRole('button', { name: 'Previous week' }).click();
  const prior = await page.getByLabel('Log date').inputValue();
  expect(prior < today).toBe(true);
  await page.getByRole('button', { name: 'Day options' }).click();
  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(page.getByLabel('Log date')).toHaveValue(today);
  await page.getByRole('button', { name: 'Day options' }).click();
  await page.getByRole('button', { name: 'Previous week' }).click();
  await page.getByRole('button', { name: 'Previous day' }).click();
  const date = await page.getByLabel('Log date').inputValue();
  expect(date < today).toBe(true);

  const fruit = tracker(page, 'Fruit');
  await expect(fruit).toHaveAttribute('data-observation', 'missing');
  await fruit.getByRole('button', { name: 'Yes: Fruit' }).tap();
  await expect(fruit).toHaveAttribute('data-observation', 'positive');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(fruit).toHaveAttribute('data-observation', 'missing');
  await details(page, 'Fruit');
  for (const [label, value] of [['No', 'negative'], ["I don't know", 'unknown'], ['Remove entry', 'missing'], ["I don't know", 'unknown']]) {
    const button = sheet(page).getByRole('button', { name: label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  await closeSheet(page);
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
  await page.getByLabel('Day note', { exact: true }).fill('Synthetic test note');
  await page.getByRole('button', { name: 'Save day note' }).click();
  await expect(page.getByText('Day note saved.')).toBeVisible();
  await expect(page.getByRole('button', {name:'Mark reviewed'})).toHaveCount(0);
  await expect(tracker(page, 'Vegetables')).toHaveAttribute('data-observation', 'missing');

  await page.reload();
  await expect(page.getByLabel('Log date')).toHaveValue(today);
  await expect(fruit).toHaveAttribute('data-observation', 'missing');
  await page.getByLabel('Log date').fill(date);
  await expect(fruit).toHaveAttribute('data-observation', 'unknown');
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
  await expect(page.getByLabel('Day note', { exact: true })).toHaveValue('Synthetic test note');
  await expect(page.getByText('Reviewed',{exact:true})).toHaveCount(0);
});

test('configures a custom tracker and preserves repeat events and explicit zero after archiving', async ({ page }) => {
  await page.goto('settings/#trackers');
  await page.getByRole('button', { name: 'Create custom tracker' }).click();
  await sheet(page).getByRole('textbox', { name: 'Name', exact: true }).fill('Practice journal');
  await sheet(page).getByLabel('Tracking type').selectOption('count');
  await sheet(page).getByLabel('Entry mode').selectOption('repeat');
  await sheet(page).getByLabel('Default unit',{exact:true}).fill('sessions');
  await sheet(page).getByRole('button', { name: 'Save tracker' }).click();
  const favourite = page.getByRole('button', { name: 'Favourite Practice journal' });
  await favourite.click();
  await expect(favourite).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('checkbox', { name: 'Show advanced controls' }).check();
  await nav(page, 'Today');
  const log = tracker(page, 'Practice journal');
  await log.getByRole('button', { name: 'Increase Practice journal' }).click();
  await expect(log.getByText('1 sessions')).toBeVisible();
  await log.getByRole('button', { name: 'Decrease Practice journal' }).click();
  await expect(log.getByText('0 sessions')).toBeVisible();
  await details(page, 'Practice journal');
  await expect(sheet(page).getByRole('spinbutton', { name: 'Frequency' })).toHaveValue('0');
  await sheet(page).getByRole('textbox', { name: 'Note', exact: true }).fill('Synthetic daily note');
  await sheet(page).getByRole('button', { name: 'Save value' }).click();
  await expect(sheet(page).getByText('Synthetic daily note', { exact: false })).toBeVisible();

  for (const count of ['1', '2']) {
    await sheet(page).getByRole('button', { name: 'Add event' }).click();
    await sheet(page).getByRole('spinbutton', { name: 'Frequency' }).fill(count);
    await sheet(page).getByRole('button', { name: 'Save event' }).click();
    await expect(sheet(page).getByText(count + ' sessions', { exact: true })).toBeVisible();
  }
  await sheet(page).getByRole('button', { name: 'Edit event 1' }).click();
  await sheet(page).getByRole('spinbutton', { name: 'Frequency' }).fill('3');
  await sheet(page).getByRole('button', { name: 'Save event' }).click();
  await expect(sheet(page).getByText('3 sessions', { exact: true })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Remove event 2' }).click();
  await expect(sheet(page).getByText('2 sessions', { exact: true })).toHaveCount(0);
  await sheet(page).getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(sheet(page).getByText('2 sessions', { exact: true })).toBeVisible();
  await closeSheet(page);

  await nav(page, 'Settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await actions(page, 'Practice journal');
  await page.getByRole('button', { name: 'Archive Practice journal' }).click();
  await nav(page, 'Today');
  await expect(log).toHaveCount(0);
  await nav(page, 'Settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await page.getByRole('button', { name: 'Restore Practice journal' }).click();
  await actions(page, 'Practice journal');
  await page.getByRole('button', { name: 'Enable Practice journal' }).click();
  await actions(page, 'Practice journal');
  await page.getByRole('button', { name: 'Edit Practice journal' }).click();
  await sheet(page).getByRole('textbox', { name: 'Name', exact: true }).fill('Renamed journal');
  await sheet(page).getByLabel('Default unit',{exact:true}).fill('visits');
  await sheet(page).getByRole('button', { name: 'Save tracker' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await nav(page, 'Today');
  await expect(tracker(page, 'Renamed journal')).toBeVisible();
  await page.reload();
  await expect(tracker(page, 'Renamed journal').getByText('0 sessions')).toBeVisible();
  await details(page, 'Renamed journal');
  await expect(sheet(page).getByText('3 sessions')).toBeVisible();
  await expect(sheet(page).getByText('2 sessions')).toBeVisible();
});

test('persists grouping, favourite order, colour, collapse and disabled state', async ({ page }) => {
  await page.goto('settings/#trackers');
  await enable(page, 'Food & Drinks', ['Fruit', 'Vegetables', 'Eggs']);
  await actions(page, 'Vegetables');
  await page.getByRole('button', { name: 'Move Vegetables up' }).click();
  await page.getByRole('button', { name: 'Favourite Eggs' }).click();
  await page.getByText('Tracker groups', { exact: true }).click();
  await page.getByLabel('New group name').fill('Personal habits');
  await page.getByRole('button', { name: 'Add group' }).click();
  await expect(page.getByRole('button', { name: 'Move group Personal habits up' })).toBeVisible();
  await actions(page, 'Fruit');
  await page.getByRole('button', { name: 'Edit Fruit' }).click();
  await sheet(page).getByRole('combobox', { name: 'Group', exact: true }).selectOption({ label: 'Personal habits' });
  await sheet(page).getByRole('checkbox', { name: 'Use a tracker colour' }).check();
  await sheet(page).getByLabel('Tracker colour', { exact: true }).fill('#557766');
  await sheet(page).getByRole('button', { name: 'Save tracker' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await nav(page, 'Today');
  await expect(page.locator('.tracker-tile:not(.rating-row)').first()).toHaveAccessibleName('Eggs');
  await expect(tracker(page, 'Fruit').locator('.tile-icon')).toHaveCSS('--tracker-colour', '#557766');
  await page.getByRole('button', { name: 'Personal habits' }).click();
  await expect(tracker(page, 'Fruit')).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Personal habits' })).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'Personal habits' }).click();
  await expect(tracker(page, 'Fruit')).toBeVisible();
  await nav(page, 'Settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await actions(page, 'Fruit');
  await page.getByRole('button', { name: 'Disable Fruit' }).click();
  await nav(page, 'Today');
  await expect(tracker(page, 'Fruit')).toHaveCount(0);
});

test('keeps multiple meal origins and reports uncertainty and food conflicts separately', async ({ page }) => {
  await page.goto('settings/#trackers');
  await enable(page, 'Food & Drinks', ['Dairy', 'Fruit']);
  await enable(page, 'Eating Habits', ['Home-cooked meals', 'Restaurant, takeaway & delivery']);
  await enable(page, 'Abstinence', ['Vegan day', 'Dairy-free']);
  await nav(page, 'Today');
  await tracker(page, 'Vegan day').getByRole('button', { name: 'Yes: Vegan day' }).click();
  await details(page, 'Vegan day');
  await expect(sheet(page).getByText('Confirmed by you')).toBeVisible();
  await closeSheet(page);
  for (const [name, ingredients] of [['Home-cooked meals', 'known'], ['Restaurant, takeaway & delivery', 'unknown']]) {
    await details(page, name);
    await sheet(page).getByRole('button', { name: 'Add event' }).click();
    await sheet(page).getByLabel('Ingredient knowledge').selectOption(ingredients);
    await sheet(page).getByRole('button', { name: 'Save event' }).click();
    await expect(sheet(page).getByText('Ingredients: ' + (ingredients === 'known' ? 'Known' : 'Unknown'))).toBeVisible();
    await closeSheet(page);
  }
  await expect(tracker(page, 'Vegan day').getByText('Your answer · ingredients incomplete', {exact:true})).toBeVisible();
  await details(page, 'Fruit');
  await sheet(page).getByRole('button', { name: 'Add food event' }).click();
  await sheet(page).getByLabel('Food or ingredient').fill('Apple with yogurt');
  await sheet(page).getByText('Additional food categories', { exact: true }).click();
  await sheet(page).getByRole('checkbox', { name: 'Dairy', exact: true }).check();
  await sheet(page).getByRole('button', { name: 'Save event' }).click();
  await expect(sheet(page).getByText('Apple with yogurt', { exact: true })).toBeVisible();
  await closeSheet(page);
  await expect(tracker(page, 'Vegan day')).toHaveAttribute('data-observation', 'negative');
  await expect(tracker(page, 'Vegan day').getByText('Conflicting records')).toBeVisible();
  await details(page, 'Dairy');
  await expect(sheet(page).getByText('Also recorded under Apple with yogurt.', { exact: true })).toBeVisible();
  await closeSheet(page);
  await details(page, 'Dairy-free');
  await expect(sheet(page).getByText('Logged consumption rules this out')).toBeVisible();
  await page.reload();
  await details(page, 'Home-cooked meals');
  await expect(sheet(page).getByText('Ingredients: Known')).toBeVisible();
  await closeSheet(page);
  await details(page, 'Restaurant, takeaway & delivery');
  await expect(sheet(page).getByText('Ingredients: Unknown')).toBeVisible();
  await closeSheet(page);
  await details(page, 'Vegan day');
  await expect(sheet(page).getByText('Confirmation conflicts with logged consumption')).toBeVisible();
  await closeSheet(page);
  await details(page, 'Fruit');
  await sheet(page).getByRole('button', { name: 'Remove event 1' }).click();
  await closeSheet(page);
  await expect(tracker(page, 'Vegan day').getByText('Your answer · ingredients incomplete', {exact:true})).toBeVisible();
});

test('scopes the symptom shortcut to enabled trackers and preserves reported symptoms', async ({ page }) => {
  await page.goto('settings/#trackers');
  await enable(page, 'Physical wellbeing', ['Headache', 'Cough']);
  await enable(page, 'Physical Activity', ['Yoga']);
  await nav(page, 'Today');
  await expect(tracker(page, 'Headache')).toHaveAttribute('data-observation', 'missing');
  await tracker(page, 'Headache').getByRole('button', { name: 'Yes: Headache' }).click();
  await expect(tracker(page, 'Headache')).toHaveAttribute('data-observation', 'positive');
  await page.getByRole('button', { name: 'Day options' }).click();
  await page.getByRole('button', { name: 'Confirm symptom absence', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Confirm no symptoms' }).click();
  await expect(tracker(page, 'Headache')).toHaveAttribute('data-observation', 'positive');
  await expect(tracker(page, 'Cough')).toHaveAttribute('data-observation', 'negative');
  await expect(tracker(page, 'Yoga')).toHaveAttribute('data-observation', 'missing');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(tracker(page, 'Cough')).toHaveAttribute('data-observation', 'missing');
});

test('checks off a snack-free day and prevents a contradictory snack log', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Get started' }).click();
  await nav(page, 'Settings');
  await page.getByRole('link', { name: /My trackers/ }).click();
  await enable(page, 'Abstinence', ['Snack-free']);
  await enable(page, 'Food & Drinks', ['Chips & salty snacks']);
  await nav(page, 'Today');
  const goal = tracker(page, 'Snack-free');
  await goal.getByRole('button', { name: 'Yes: Snack-free' }).click();
  await expect(goal).toHaveAttribute('data-observation', 'positive');
  await tracker(page, 'Chips & salty snacks').getByRole('button', { name: 'Yes: Chips & salty snacks' }).click();
  await expect(page.getByRole('alert')).toContainText('Conflicting journal entry');
  await page.reload();
  await expect(goal).toHaveAttribute('data-observation', 'positive');
  await expect(tracker(page, 'Chips & salty snacks')).toHaveAttribute('data-observation', 'missing');
});
