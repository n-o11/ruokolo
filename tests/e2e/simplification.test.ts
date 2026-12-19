import { expect, test, type Page } from '@playwright/test';

function nav(page: Page, name: string) {
  return page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name, exact: true }).click();
}

const food = ['Chips & salty snacks', 'Red meat', 'Fruit', 'Vegetables', 'Restaurant, takeaway & delivery'];

async function enableTrackers(page: Page, group: string, names: readonly string[]) {
  for (const name of names) {
    const section = page.locator('#catalogue details').filter({has:page.getByRole('button',{name,exact:true,includeHidden:true})});
    if(await section.getAttribute('open')===null)await section.locator('summary').click();
    const button=section.getByRole('button',{name,exact:true});await button.click();
    if(['Water intake','Walking'].includes(name)){const setup=page.getByRole('dialog',{name,exact:true});if(name==='Water intake')await setup.getByLabel('Recording mode').selectOption('amount');await setup.getByRole('button',{name:'Save tracker'}).click();await expect(setup).toHaveCount(0);}
    await expect(button).toHaveAttribute('aria-pressed','true');
  }
}

async function startFood(page: Page, five: boolean) {
  await page.goto('settings/#trackers');
  await enableTrackers(page, 'Food & Drinks', [
    ...food.slice(0, 4), ...(five ? [] : ['Processed meat', 'Sweets & candy', 'Sugary drinks', 'Alcohol'])
  ]);
  await enableTrackers(page, 'Eating Habits', ['Restaurant, takeaway & delivery', ...(five ? [] : ['Home-cooked meals'])]);
  // This scenario deliberately uses food-only lists; record real opt-outs of the three defaults.
  for(const name of ['Energy level','Mood','Stress level']){
    const section=page.locator('#catalogue details').filter({has:page.getByRole('button',{name,exact:true,includeHidden:true})});
    if(await section.getAttribute('open')===null)await section.locator('summary').click();
    const button=section.getByRole('button',{name,exact:true});
    await expect(button).toHaveAttribute('aria-pressed','true');await button.click();await expect(button).toHaveAttribute('aria-pressed','false');
  }
  await nav(page, 'Today');
  await expect(page.locator('.tracker-tile')).toHaveCount(five ? 5 : 10);
}

test('logs five selected foods, reviews only blank foods and preserves data across modes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startFood(page, true);
  for (const name of ['Fruit', 'Vegetables', 'Restaurant, takeaway & delivery']) {
    await page.getByRole('button', { name: 'Yes: ' + name, exact: true }).click();
  }
  const chips = page.getByRole('article', { name: food[0], exact: true });
  await expect(chips).toHaveAttribute('data-observation', 'missing');
  await page.getByRole('button', { name: 'Dismiss update' }).click();
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: 'test-results/daily-journal/today-5.png' });
  await page.getByRole('button', { name: 'Day options' }).click();
  await page.getByRole('button', { name: 'Confirm remaining food' }).click();
  await page.getByRole('button', { name: 'Confirm no remaining food' }).click();
  await expect(chips).toHaveAttribute('data-observation', 'negative');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(chips).toHaveAttribute('data-observation', 'missing');
  for (const advanced of [true, false]) {
    await nav(page, 'Settings');
    await page.getByRole('link', { name: /My trackers/ }).click();
    await page.getByRole('checkbox', { name: 'Show advanced controls' }).setChecked(advanced);
    await nav(page, 'Today');
    await expect(page.getByRole('article', { name: 'Fruit', exact: true })).toHaveAttribute('data-observation', 'positive');
    await expect(page.locator('.simple-tile')).toHaveCount(advanced ? 0 : 5);
  }
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Fruit', exact: true })).toContainText('1 day');
  await nav(page, 'Calendar');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Calendar view').selectOption('matrix');
  const monthly = page.getByRole('region', { name: 'Scrollable tracker matrix' });
  expect(await monthly.evaluate((element) => element.scrollWidth)).toBe(await monthly.evaluate((element) => element.clientWidth));
  const height = await monthly.evaluate((element) => element.clientHeight);
  await page.getByRole('checkbox', { name: 'Compact matrix', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Hide group headings' }).check();
  expect(await monthly.evaluate((element) => element.clientHeight)).toBeLessThan(height);
  await page.getByLabel('Calendar view').selectOption('annual');
  await page.getByRole('checkbox', { name: 'Compact annual matrix' }).check();
  await expect(page.locator('.annual-matrix tbody tr')).toHaveCount(12);
});

test('logs symptoms and medication without details', async ({ page }) => {
  await page.goto('settings/#trackers');
  await enableTrackers(page, 'Physical wellbeing', ['Headache', 'Fatigue', 'Nausea']);
  await enableTrackers(page, 'Medication & Supplements', ['Other medication']);
  await nav(page, 'Today');
  for (const name of ['Headache', 'Fatigue', 'Nausea', 'Other medication']) {
    await page.getByRole('button', { name: 'Yes: ' + name, exact: true }).click();
    await expect(page.getByRole('article', { name, exact: true })).toHaveAttribute('data-observation', 'positive');
  }
});

test('logs a mixed plant selection with all food trackers disabled', async ({ page }) => {
  await page.goto('settings/#trackers');
  await enableTrackers(page, 'Physical Activity', ['Walking']);
  await nav(page, 'Settings');
  await page.getByRole('checkbox', { name: /Show plant logging/ }).check();
  await nav(page, 'Today');
  await page.getByRole('button', { name: 'Add plants', exact: true }).click();
  for (const name of ['Oats', 'Banana', 'Apple', 'Carrot']) {
    await page.getByRole('searchbox', { name: 'Search plants' }).fill(name);
    await page.getByRole('button', { name: 'Add plant ' + name, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add plants', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search plants' }).fill('Oats');
  await expect(page.getByRole('button', { name: 'Already added Oats' })).toBeDisabled();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Details for Plants logged' }).click();
  await expect(page.getByRole('list', { name: 'Saved plant entries' }).getByRole('listitem')).toHaveCount(4);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await nav(page, 'Insights');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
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
  await page.getByRole('button', { name: 'Get started' }).click();
  await nav(page, 'Settings');
  await page.getByRole('link', { name: 'Challenges', exact: true }).click();
  await page.getByRole('button', { name: 'New challenge', exact: true }).click();
  await page.getByRole('button', { name: /^Custom challenge/ }).click();
  await page.getByLabel('Name',{exact:true}).fill('Daily exercise');
  await page.getByRole('button', { name: 'Save challenge' }).click();
  await nav(page, 'Today');
  await expect(page.getByRole('region',{name:'Daily challenges'})).toHaveCount(0);
  await nav(page,'Challenges');
  const met=page.getByRole('article',{name:'Daily exercise',exact:true}).getByRole('button',{name:'Met: Daily exercise',exact:true});
  await met.click();await expect(met).toHaveAttribute('aria-pressed','true');
});

for (const count of [10, 30]) {
  test('captures Today with ' + count + ' selected trackers', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await startFood(page, false);
    if (count === 30) {
      await nav(page, 'Settings');
      await page.getByRole('link', { name: /My trackers/ }).click();
      for (const [group, names] of [
        ['Physical wellbeing', ['Headache', 'Cough', 'Nausea', 'Fatigue', 'Back pain', 'Bloating', 'Dizziness', 'Runny nose']],
        ['Physical Activity', ['Yoga', 'Workout', 'Walking', 'Cycling', 'Meditation', 'Water intake', 'Sleep duration', 'Sleep quality']],
        ['Medication & Supplements', ['Pain medication', 'Other medication', 'Vitamins', 'Minerals']]
      ] as const) {
    for (const name of names) {const section=page.locator('#catalogue details').filter({has:page.getByRole('button',{name,exact:true,includeHidden:true})});if(await section.getAttribute('open')===null)await section.locator('summary').click(); await section.getByRole('button', { name, exact: true }).click(); if (['Water intake','Walking'].includes(name)) {const setup=page.getByRole('dialog',{name,exact:true});if(name==='Water intake')await setup.getByLabel('Recording mode').selectOption('amount'); await setup.getByRole('button', { name: 'Save tracker' }).click(); await expect(setup).toHaveCount(0); } }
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
    await page.setViewportSize({ width: 1440, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
    const cells = page.locator('.tracker-tile');
    const order = await cells.evaluateAll(items => items.map(item => item.getAttribute('aria-label')));
    const first = await cells.first().boundingBox();
    const second = await cells.nth(1).boundingBox();
    expect(second!.x).toBe(first!.x);
    expect(second!.y).toBeGreaterThanOrEqual(first!.y + first!.height);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    expect(await cells.evaluateAll(items => items.map(item => item.getAttribute('aria-label')))).toEqual(order);
    if (count === 30) {
      await page.getByRole('button', { name: 'Previous day' }).click();
      await expect(cells).toHaveCount(count);
      await page.getByRole('button', { name: 'Yes: Vitamins', exact: true }).click();
      await expect(page.getByRole('article', { name: 'Vitamins', exact: true })).toHaveAttribute('data-observation', 'positive');
      await page.getByRole('button', { name: 'Today', exact: true }).click();
      await expect(page.getByRole('article', { name: 'Vitamins', exact: true })).toHaveAttribute('data-observation', 'missing');
      await expect(page.locator('.tracker-tile[data-observation="positive"]')).toHaveCount(food.length);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 390, height });
    }
    if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: 'test-results/daily-journal/today-' + count + '.png', fullPage: true });
    if (count === 10) {
      for (const name of ['Processed meat', 'Sweets & candy', 'Sugary drinks', 'Home-cooked meals', 'Alcohol']) {
        const button = page.getByRole('button', { name: 'Yes: ' + name, exact: true });
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport();
        await button.click();
      }
      await expect(page.locator('.tracker-tile[data-observation="positive"]')).toHaveCount(10);
    }
  });
}
