import { expect, test } from '@playwright/test';

test('mencatat pengeluaran', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Uang Keluar' }).click();
  await page.getByLabel('Jumlah (Rp)').pressSequentially('25000');
  await page.getByRole('button', { name: 'Makan' }).click();
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.locator('app-home')).toContainText('-Rp 25.000');
});

test('mencatat tanpa jaringan, lalu terkirim saat tersambung', async ({ page }) => {
  const session = {
    token: 't',
    user: { id: 'u', name: 'Ayah', email: 'a@x.id' },
    family: { name: 'Kami', inviteCode: 'ABCDEFGH', ownerId: 'u', members: [{ id: 'u', name: 'Ayah' }] },
  };
  let online = true;
  const saved = new Map<string, object>();
  await page.addInitScript(
    (value) => localStorage.setItem('keuangan-keluarga:session', value),
    JSON.stringify(session),
  );
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (!online) {
      return route.abort('internetdisconnected');
    }
    if (path.endsWith('/me')) {
      return route.fulfill({ json: { user: session.user, family: session.family } });
    }
    if (path.endsWith('/data')) {
      return route.fulfill({ json: { transactions: [...saved.values()], budgets: {} } });
    }
    const id = path.split('/').at(-1)!;
    saved.set(id, { id, ...route.request().postDataJSON() });
    return route.fulfill({ status: 204 });
  });

  await page.goto('/');
  const home = page.locator('app-home');
  await expect(home).toContainText('Halo, Ayah');
  online = false;
  await page.getByRole('button', { name: 'Uang Keluar' }).click();
  await page.getByLabel('Jumlah (Rp)').pressSequentially('25000');
  await page.getByRole('button', { name: 'Makan' }).click();
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(home).toContainText('1 catatan tersimpan di perangkat, belum terkirim');
  await expect(home).toContainText('Menunggu koneksi');

  // Tetap ada setelah aplikasi dimuat ulang tanpa server
  await page.reload();
  await expect(home).toContainText('-Rp 25.000');
  expect(saved.size).toBe(0);

  online = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(home).not.toContainText('belum terkirim');
  await expect(home).toContainText('-Rp 25.000');
  expect(saved.size).toBe(1);
});

test('Android: tombol banner membuka dialog pasang', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('app-home')).toContainText('Catatan terbaru');
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: () => {
        document.title = 'dialog pasang';
        return Promise.resolve();
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(event);
  });
  await page.getByRole('button', { name: 'Pasang', exact: true }).click();
  await expect(page).toHaveTitle('dialog pasang');
  await expect(page.locator('.install')).toHaveCount(0);
});

test.describe('iPhone', () => {
  test.use({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Safari/604.1',
  });

  test('banner menampilkan cara pasang dan tetap tertutup setelah ditutup', async ({ page }, info) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Caranya' }).click();
    const banner = page.locator('.install');
    await expect(banner).toContainText('Tambahkan ke Layar Utama');
    await page.screenshot({ path: info.outputPath('banner.png') });
    await banner.getByRole('button', { name: 'Tutup' }).click();
    await page.reload();
    await expect(page.locator('app-home')).toContainText('Catatan terbaru');
    await expect(banner).toHaveCount(0);
  });
});
