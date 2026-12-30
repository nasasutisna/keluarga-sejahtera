import { expect, test } from '@playwright/test';

test('mencatat pengeluaran', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Uang Keluar' }).click();
  await page.getByLabel('Jumlah (Rp)').pressSequentially('25000');
  await page.getByRole('button', { name: 'Makan' }).click();
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.locator('app-home')).toContainText('-Rp 25.000');
});
