import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Form baru menerima ketikan setelah animasi bukanya selesai dan fokus berpindah ke sana */
async function openExpenseForm(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Uang Keluar' }).click();
  await expect(page.locator('ion-modal:focus-within')).toBeVisible();
}

test('mencatat pengeluaran', async ({ page }) => {
  await page.goto('/');
  await openExpenseForm(page);
  await page.getByLabel('Jumlah (Rp)').pressSequentially('25000');
  await page.getByRole('button', { name: 'Makan' }).click();
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.locator('app-home')).toContainText('-Rp 25.000');
});

test('tombol + di navigasi menawarkan uang masuk atau keluar', async ({ page }) => {
  await page.goto('/riwayat');
  const add = page.getByRole('button', { name: 'Tambah' });
  const menu = page.locator('app-add-menu');

  // Ditutup tanpa memilih tidak membuka form
  await add.click();
  await menu.getByRole('button', { name: 'Tutup' }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.locator('app-transaction-form')).toHaveCount(0);

  await add.click();
  await menu.getByRole('button', { name: 'Uang Masuk' }).click();
  await expect(page.locator('app-transaction-form')).toContainText('Catat Uang Masuk');
});

test('memilih tanggal lewat kalender', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 20, 10));
  await page.goto('/');
  await openExpenseForm(page);
  const field = page.locator('.picked-date');
  const calendar = page.locator('ion-datetime');
  await expect(field).toContainText('20 Jan 2027');

  // Batal tidak mengubah tanggal
  await field.click();
  await calendar.locator('.calendar-day[data-day="5"][data-month="1"]').click();
  await calendar.getByText('Batal').click();
  await expect(calendar).toHaveCount(0);
  await expect(field).toContainText('20 Jan 2027');

  await field.click();
  await calendar.locator('.calendar-day[data-day="5"][data-month="1"]').click();
  await calendar.getByText('Pilih', { exact: true }).click();
  await expect(calendar).toHaveCount(0);
  await expect(field).toContainText('5 Jan 2027');

  await page.getByLabel('Jumlah (Rp)').pressSequentially('25000');
  await page.getByRole('button', { name: 'Makan' }).click();
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.locator('app-home')).toContainText('5 Januari');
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
  await expect(page.locator('.login-prompt')).toHaveCount(0);
  online = false;
  await openExpenseForm(page);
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

test('Beranda mengajak masuk atau daftar bila belum login', async ({ page }, info) => {
  await page.goto('/');
  const prompt = page.locator('.login-prompt');
  await expect(prompt).toBeVisible();
  await page.screenshot({ path: info.outputPath('ajakan.png') });
  const submit = page.locator('app-account ion-button[type=submit]');
  await prompt.getByRole('button', { name: 'Daftar' }).click();
  await expect(submit).toHaveText('Daftar');
  await expect(page.locator('app-account').getByLabel('Nama', { exact: true })).toBeVisible();

  // Halaman Pengaturan sudah pernah dibuka: form tetap mengikuti tombol yang dipilih
  await page.locator('ion-tab-button', { hasText: 'Beranda' }).click();
  await prompt.getByRole('button', { name: 'Masuk' }).click();
  await expect(submit).toHaveText('Masuk');
});

for (const status of [undefined, 'Istri']) {
  test(`mendaftar tanpa mengisi nama keluarga, status ${status ?? 'kosong'}`, async ({ page }, info) => {
    let body: unknown;
    await page.route('**/api/v1/auth/register', (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: {} });
    });
    await page.goto('/');
    await page.locator('.login-prompt').getByRole('button', { name: 'Daftar' }).click();
    const form = page.locator('app-account');
    await expect(form.getByLabel('Nama keluarga')).toHaveCount(0);
    await expect(form).toContainText('Anda akan menjadi pengelola keuangan keluarga');
    await expect(form.locator('[aria-pressed=true]')).toHaveCount(0);
    if (status) {
      await form.getByRole('button', { name: status, exact: true }).click();
      await expect(form.locator('[aria-pressed=true]')).toHaveText(status);
    }
    await page.screenshot({ path: info.outputPath('daftar.png') });
    await form.getByLabel('Nama', { exact: true }).fill('Budi');
    await form.getByLabel('Email').fill('budi@x.id');
    await form.getByLabel('Password', { exact: true }).fill('rahasia123');
    await form.locator('ion-button[type=submit]').click();
    await expect(page.locator('app-verify-email')).toBeVisible();
    expect(body).toEqual({
      name: 'Budi',
      email: 'budi@x.id',
      password: 'rahasia123',
      familyName: 'Budi',
      ...(status && { role: status.toLowerCase() }),
    });
  });
}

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

test('password bisa ditampilkan dan tombol Masuk menampilkan loading', async ({ page }) => {
  let respond = (): void => undefined;
  const held = new Promise<void>((resolve) => (respond = resolve));
  await page.route('**/api/v1/auth/login', async (route) => {
    await held;
    return route.fulfill({ status: 401, json: { message: 'Email atau password salah' } });
  });
  await page.goto('/pengaturan');
  const form = page.locator('app-account');
  const password = form.locator('input.native-input').nth(1);
  await form.getByLabel('Email').fill('budi@x.id');
  await password.fill('rahasia123');
  await expect(password).toHaveAttribute('type', 'password');
  await form.getByRole('button', { name: 'Tampilkan password' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await form.getByRole('button', { name: 'Sembunyikan password' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(password).toHaveValue('rahasia123');

  const submit = form.locator('ion-button[type=submit]');
  await submit.click();
  await expect(submit.locator('ion-spinner')).toBeVisible();
  respond();
  await expect(submit).toHaveText('Masuk');
});

test('batas belanja: loading di tombol Simpan, isian tetap ada bila gagal', async ({ page }) => {
  const user = { id: 'u', name: 'Ayah', email: 'a@x.id' };
  const family = { name: 'Kami', inviteCode: 'ABCDEFGH', ownerId: 'u', members: [{ id: 'u', name: 'Ayah' }] };
  await page.addInitScript(
    (value) => localStorage.setItem('keuangan-keluarga:session', value),
    JSON.stringify({ token: 't', user, family }),
  );
  let respond = (): void => undefined;
  let held = new Promise<void>((resolve) => (respond = resolve));
  let status = 500;
  let sent: unknown;
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes('/budgets/')) {
      sent = route.request().postDataJSON();
      await held;
      return route.fulfill(status === 204 ? { status } : { status, json: { message: 'Gagal' } });
    }
    return route.fulfill({ json: path.endsWith('/me') ? { user, family } : { transactions: [], budgets: {} } });
  });
  await page.goto('/anggaran');
  await page.locator('app-budget ion-item', { hasText: 'Makan' }).click();
  const panel = page.locator('app-amount-form');
  const amount = panel.locator('input');
  // Kolom difokuskan setelah animasi buka panel selesai
  await expect(amount).toBeFocused();
  await amount.pressSequentially('1500000');
  await expect(amount).toHaveValue('1.500.000');
  // Menghapus angka di tengah: titik menyesuaikan, kursor tidak lompat ke akhir
  await amount.evaluate((input: HTMLInputElement) => input.setSelectionRange(1, 1));
  await amount.press('Backspace');
  await amount.pressSequentially('2');
  await expect(amount).toHaveValue('2.500.000');
  const save = panel.locator('ion-button[type=submit]');
  await save.click();
  await expect(save.locator('ion-spinner')).toBeVisible();
  respond();
  await expect(save).toHaveText('Simpan');
  await expect(amount).toHaveValue('2.500.000');
  expect(sent).toEqual({ amount: 2500000 });

  status = 204;
  held = Promise.resolve();
  await save.click();
  await expect(panel).toHaveCount(0);
});
