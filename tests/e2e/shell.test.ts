import { expect, test } from '@playwright/test';

test('prerendered navigation works under the project base path at mobile width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('./');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  await expect(nav.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
  for (const section of ['Calendar', 'Insights', 'Settings']) {
    await nav.getByRole('link', { name: section }).click();
    await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
    await page.reload();
    await expect(nav.getByRole('link', { name: section })).toHaveAttribute('aria-current', 'page');
  }
  await expect(nav.getByRole('link')).toHaveCount(4);
  await page.getByRole('link', { name: 'Challenges', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Challenges', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('theme survives reload and the catalogue is discoverable', async ({ page }) => {
  await page.goto('settings/');
  const theme = page.getByLabel('Theme');
  await theme.selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(theme).toHaveValue('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('link', { name: /My trackers/ }).click();
  const catalogue = page.locator('#catalogue');
  await catalogue.getByText('Food & drinks', { exact: true }).click();
  await expect(catalogue.getByRole('button', { name: 'Fruit', exact: true })).toBeVisible();
});
