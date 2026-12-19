import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
const appVersion = JSON.parse(readFileSync('package.json', 'utf8')).version;
import { open, readFile } from 'node:fs/promises';

test('downloads a JSON backup, rejects invalid input, and confirms replacement and local deletion', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
  await page.getByLabel('Day note', { exact: true }).fill('=Synthetic backup note');
  await page.getByRole('button', { name: 'Save day note' }).click();
  await expect(page.getByText('Day note saved.')).toBeVisible();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Data & backups' }).click();

  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON backup' }).click();
  const file = await downloaded;
  const backup = await readFile(await file.path(), 'utf8');
  expect(JSON.parse(backup).appVersion).toBe(appVersion);
  expect(JSON.parse(backup).data.days[0].note).toBe('=Synthetic backup note');
  await expect(page.getByText('Backup prepared. Check your browser’s downloads.')).toBeVisible();

  await page.getByRole('combobox', { name: 'Export records', exact: true }).selectOption('notes');
  const csvDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const csv = await readFile(await (await csvDownload).path(), 'utf8');
  expect(csv).toContain("'=Synthetic backup note");

  const picker = page.getByLabel('Choose backup file');
  await picker.setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await expect(page.getByRole('alert')).toContainText('not valid JSON');
  await picker.setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  const preview = page.getByRole('dialog', { name: 'Restore preview' });
  await expect(preview.getByText('Day records')).toBeVisible();
  await expect(preview.getByRole('button', { name: 'Replace journal from backup' })).toBeDisabled();
  await preview.getByRole('button', { name: 'Close dialog' }).click();

  await page.getByRole('button', { name: 'Delete local data', exact: true }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Delete local journal' });
  await expect(deleteDialog.getByRole('button', { name: 'Permanently delete journal' })).toBeDisabled();
  await deleteDialog.getByLabel('Type DELETE to confirm').fill('DELETE');
  await deleteDialog.getByRole('button', { name: 'Permanently delete journal' }).click();
  await expect(page.getByText('Local journal data deleted.', { exact: false })).toBeVisible();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible();
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
  await expect(page.getByLabel('Day note', { exact: true })).toHaveValue('');

  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Data & backups' }).click();
  await picker.setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await preview.getByLabel('Type REPLACE to confirm').fill('REPLACE');
  await preview.getByRole('button', { name: 'Replace journal from backup' }).click();
  await expect(page.getByText('Backup restored.', { exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Today' }).click();
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
  await expect(page.getByLabel('Day note', { exact: true })).toHaveValue('=Synthetic backup note');
});

async function shot(page: Page, name: string) {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    if (process.env.CAPTURE_REGRESSION_SCREENSHOTS) await page.screenshot({ path: 'test-results/settings-and-install/' + name + '-' + scheme + '.png', animations: 'disabled' });
  }
}

test('captures installation guidance and data management in both themes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('settings/#install');
  const install = page.locator('#install');
  await expect(install.getByText('iPhone or iPad', { exact: true })).toBeVisible();
  await install.scrollIntoViewIfNeeded();
  await shot(page, 'installation');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('settings/#data-management');
  const data = page.locator('#data-management');
  await data.scrollIntoViewIfNeeded();
  await expect(data.getByRole('heading', { name: 'Data management' })).toBeVisible();
  await shot(page, 'data-management');
});

test('oversized and invalid backups cannot replace the shared journal', async ({ page, context }, testInfo) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
  await page.getByLabel('Day note', { exact: true }).fill('Synthetic note in two tabs');
  await page.getByRole('button', { name: 'Save day note' }).click();
  await expect(page.getByText('Day note saved.')).toBeVisible();

  const second = await context.newPage();
  await second.goto('settings/#data-management');
  const picker = second.getByLabel('Choose backup file');
  const path = testInfo.outputPath('oversized-synthetic.json');
  const file = await open(path, 'w');
  try { await file.truncate(128 * 1024 * 1024 + 1); }
  finally { await file.close(); }
  await picker.setInputFiles(path);
  await expect(second.getByRole('alert')).toContainText('exceeds 128 MiB');
  await expect(second.getByRole('dialog', { name: 'Restore preview' })).toHaveCount(0);
  await picker.setInputFiles({ name: 'malformed.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await expect(second.getByRole('alert')).toContainText('not valid JSON');
  await page.reload();
  await page.getByRole('button', { name: /^(Add|Edit) note$/ }).click();
  await expect(page.getByLabel('Day note', { exact: true })).toHaveValue('Synthetic note in two tabs');

  await second.getByRole('button', { name: 'Delete local data', exact: true }).click();
  const dialog = second.getByRole('dialog', { name: 'Delete local journal' });
  await dialog.getByLabel('Type DELETE to confirm').fill('DELETE');
  await dialog.getByRole('button', { name: 'Permanently delete journal' }).click();
  await expect(second.getByText('Local journal data deleted.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Get started' })).toBeVisible();
});
