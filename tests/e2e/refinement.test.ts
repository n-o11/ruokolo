import { expect, test } from '@playwright/test';

test('captures isolated light and dark views and checks responsive layouts', async ({ page }) => {
  const output = 'test-results/responsive-layouts';
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Welcome to Ruokolo' })).toBeVisible();
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 900 });

  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: output + '/onboarding-' + scheme + '.png', animations: 'disabled' });
  }

  await page.goto('settings/#trackers');
  for (const [group, names] of [
    ['Food & Drinks', ['Fruit', 'Chips & salty snacks']],
    ['Eating Habits', ['Home-cooked meals', 'Restaurant, takeaway & delivery']],
    ['Physical wellbeing', ['Headache', 'Cough']],
    ['Physical Activity', ['Yoga', 'Water intake', 'Sleep duration']]
  ] as const) {
    for (const name of names) {const section=page.locator('#catalogue details').filter({has:page.getByRole('button',{name,exact:true,includeHidden:true})});if(await section.getAttribute('open')===null)await section.locator('summary').click(); await section.getByRole('button', { name, exact: true }).click(); if (['Water intake','Walking'].includes(name)) {const setup=page.getByRole('dialog',{name,exact:true});if(name==='Water intake')await setup.getByLabel('Recording mode').selectOption('amount'); await setup.getByRole('button', { name: 'Save tracker' }).click(); await expect(setup).toHaveCount(0); } }
  }
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  for (const name of ['Fruit', 'Home-cooked meals', 'Headache', 'Yoga']) {
    await page.getByRole('button', { name: 'Yes: ' + name, exact: true }).click();
  }
  const primary = page.getByRole('navigation', { name: 'Primary' });
  await primary.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: /My trackers/ }).click();
  await page.getByRole('checkbox', { name: 'Show advanced controls' }).check();
  await primary.getByRole('link', { name: 'Today' }).click();
  const water = page.getByRole('article', { name: 'Water intake', exact: true });
  await expect(water).toHaveAttribute('data-observation', 'missing');
  await water.getByRole('button', { name: 'Increase Water intake' }).click();
  await expect(water.getByText('0.25 L')).toBeVisible();
  await page.getByRole('button', { name: 'Increase Sleep duration' }).click();
  await expect(page.getByRole('article', { name: 'Sleep duration' }).getByText('15m')).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss update' }).click();

  const nav = page.getByRole('navigation', { name: 'Primary' });
  for (const [width, columns] of [[360, 1], [390, 1], [768, 1], [1440, 2]]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(await page.locator('.tile-grid').first().evaluate((element) =>
      getComputedStyle(element).flexDirection)).toBe('column');
    await expect(nav).toHaveCSS('position', width < 768 ? 'fixed' : 'static');
  }
  await page.setViewportSize({ width: 390, height: 1060 });
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: output + '/today-' + scheme + '.png', animations: 'disabled' });
  }

  await nav.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: /My trackers/ }).click();
  await expect(page.getByRole('heading', { name: 'My trackers' })).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Search trackers' });
  await search.fill('dairy');
  await expect(page.locator('#catalogue').getByRole('button', { name: 'Dairy', exact: true })).toBeVisible();
  await expect(page.locator('#catalogue').getByRole('button', { name: 'Fruit', exact: true })).toHaveCount(0);
  await search.clear();

  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 1320 });
  await search.blur();
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: output + '/settings-' + scheme + '.png', animations: 'disabled' });
  }
});
