import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { FinanceStore, STORAGE_KEY, parseData } from './finance.store';
import { parseAmount, rupiah, shiftMonth } from './format';
import type { Transaction } from './models';
import { OUTBOX_KEY } from './outbox';
import { SessionStore, authInterceptor } from './session';
import type { Role, Session } from './session';

const tx = (over: Partial<Transaction>): Transaction => ({
  id: '1',
  type: 'expense',
  amount: 1000,
  categoryId: 'makan',
  date: '2026-03-10',
  note: '',
  ...over,
});

describe('FinanceStore', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
  });

  it('menghitung saldo, pemasukan, dan pengeluaran per bulan', async () => {
    const store = TestBed.inject(FinanceStore);
    await store.save(tx({ id: 'a', type: 'income', categoryId: 'gaji', amount: 5000, date: '2026-02-01' }));
    await store.save(tx({ id: 'b', amount: 2000 }));
    expect(store.month()).toBe('2026-03');
    expect(store.income()).toBe(0);
    expect(store.expense()).toBe(2000);
    expect(store.balance()).toBe(3000);
    expect(store.spentByCategory()).toEqual({ makan: 2000 });
  });

  it('menghitung tren pemasukan dan pengeluaran 6 bulan, termasuk lintas tahun', async () => {
    const store = TestBed.inject(FinanceStore);
    await store.save(tx({ id: 'a', type: 'income', categoryId: 'gaji', amount: 5000, date: '2025-09-01' }));
    await store.save(tx({ id: 'b', type: 'income', categoryId: 'gaji', amount: 7000, date: '2026-01-05' }));
    await store.save(tx({ id: 'c', type: 'income', categoryId: 'bonus', amount: 1000, date: '2026-02-05' }));
    await store.save(tx({ id: 'd', amount: 2000, date: '2026-02-10' }));
    const trend = store.monthlyTrend();
    expect(trend.map((m) => m.month)).toEqual(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
    expect(trend.map((m) => m.income)).toEqual([5000, 0, 0, 0, 7000, 1000]);
    expect(trend.map((m) => m.expense)).toEqual([0, 0, 0, 0, 0, 2000]);
    expect(trend.map((m) => m.incomeChange)).toEqual([5000, -5000, 0, 0, 7000, -6000]);
    expect(trend[5].expenseChange).toBe(2000);
  });

  it('mengubah, menghapus, dan menyimpan data', async () => {
    const store = TestBed.inject(FinanceStore);
    await store.save(tx({}));
    await store.save(tx({ amount: 4000 }));
    expect(store.transactions().length).toBe(1);
    expect(parseData(localStorage.getItem(STORAGE_KEY)!).transactions[0].amount).toBe(4000);
    await store.remove('1');
    expect(store.transactions()).toEqual([]);
  });

  it('mode server tidak menyentuh data lokal, dan kembali lokal saat keluar', async () => {
    const store = TestBed.inject(FinanceStore);
    const sessions = TestBed.inject(SessionStore);
    const http = TestBed.inject(HttpTestingController);
    await store.save(tx({ id: 'lokal' }));
    const saved = localStorage.getItem(STORAGE_KEY);

    sessions.set({
      token: 't',
      user: { id: 'u', name: 'Ayah', email: 'a@x.id' },
      family: { name: 'Kami', inviteCode: 'ABCDEFGH', ownerId: 'u', members: [] },
    });
    expect(store.transactions()).toEqual([]);
    const removing = store.remove('lokal');
    const request = http.expectOne('/api/v1/transactions/lokal');
    expect(request.request.headers.get('Authorization')).toBe('Bearer t');
    request.flush('', { status: 401, statusText: 'Unauthorized' });
    await expect(removing).rejects.toBeTruthy();

    expect(sessions.session()).toBeNull();
    expect(store.transactions().map((t) => t.id)).toEqual(['lokal']);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(saved);
  });

  it('memisahkan uang keluarga dan dompet pribadi', async () => {
    const store = TestBed.inject(FinanceStore);
    const sessions = TestBed.inject(SessionStore);
    const http = TestBed.inject(HttpTestingController);
    sessions.set({
      token: 't',
      user: { id: 'istri', name: 'Bunda', email: 'b@x.id' },
      family: { name: 'Kami', inviteCode: 'ABCDEFGH', ownerId: 'suami', members: [{ id: 'istri', name: 'Bunda' }] },
    });
    TestBed.tick(); // jalankan sinkronisasi otomatis setelah login
    http.match('/api/v1/me').forEach((r) => r.flush(sessions.session()));
    await new Promise((resolve) => setTimeout(resolve));
    http.match('/api/v1/data').forEach((r) =>
      r.flush({
        budgets: {},
        transactions: [
          tx({ id: 'j', categoryId: 'jatah', amount: 500, recipientId: 'istri', ownerId: '' }),
          tx({ id: 'p', categoryId: 'jajan', amount: 200, ownerId: 'istri' }),
        ],
      }),
    );
    await new Promise((resolve) => setTimeout(resolve));
    store.month.set('2026-03');

    expect(store.expense()).toBe(500);
    expect(store.income()).toBe(0);
    store.selectWallet('istri');
    expect(store.income()).toBe(500);
    expect(store.expense()).toBe(200);
    expect(store.balance()).toBe(300);
    expect(store.familySpent()).toEqual({ jatah: 500 });
  });

  it('tab dompet memakai status anggota bila sudah diatur', () => {
    const store = TestBed.inject(FinanceStore);
    const sessions = TestBed.inject(SessionStore);
    const login = (members: { id: string; name: string; role?: Role }[]): string[] => {
      sessions.set({
        token: 't',
        user: { id: 'a', name: 'Budi', email: 'b@x.id' },
        family: { name: 'Kami', inviteCode: 'ABCDEFGH', ownerId: 'a', members },
      });
      return store.walletTabs().map((w) => w.label);
    };
    expect(
      login([
        { id: 'a', name: 'Budi', role: 'suami' },
        { id: 'b', name: 'Winda', role: 'istri' },
        { id: 'c', name: 'Rani' },
      ]),
    ).toEqual(['Keluarga', 'Pribadi', 'Istri', 'Rani']);
    expect(
      login([
        { id: 'a', name: 'Budi' },
        { id: 'c', name: 'Rani', role: 'anak' },
        { id: 'd', name: 'Dika', role: 'anak' },
        { id: 'e', name: 'Nenek', role: 'lainnya' },
      ]),
    ).toEqual(['Keluarga', 'Pribadi', 'Anak · Rani', 'Anak · Dika', 'Nenek']);
  });

  it('akun anak hanya punya dompet sendiri', () => {
    const store = TestBed.inject(FinanceStore);
    TestBed.inject(SessionStore).set({
      token: 't',
      user: { id: 'anak', name: 'Adik', email: 'c@x.id' },
      family: { name: 'Kami', access: false, inviteCode: '', ownerId: 'suami', members: [] },
    });
    expect(store.wallets().map((w) => w.id)).toEqual(['anak']);
    store.selectWallet('');
    expect(store.wallet()).toBe('anak');
  });

  it('menolak file yang tidak valid', () => {
    expect(() => parseData('{}')).toThrow();
    const bad = { transactions: [tx({ amount: -5 })], budgets: {} };
    expect(() => parseData(JSON.stringify(bad))).toThrow();
  });

  it('cadangan dengan kategori keluarga tetap bisa dibaca', () => {
    const data = {
      categories: [{ id: 'k-1', name: 'Kurban', icon: '🐐' }],
      transactions: [tx({ categoryId: 'k-1' })],
      budgets: {},
    };
    expect(parseData(JSON.stringify(data))).toEqual(data);
    expect(() => parseData(JSON.stringify({ ...data, categories: [] }))).toThrow();
  });

  it('memformat rupiah dan bulan', () => {
    expect(rupiah(-1500000)).toBe('-Rp 1.500.000');
    expect(parseAmount('Rp 25.000')).toBe(25000);
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });

  it('langganan habis: data keluarga hanya bisa dibaca, mode lokal tetap bisa', () => {
    const store = TestBed.inject(FinanceStore);
    const sessions = TestBed.inject(SessionStore);
    const subscription = { activeUntil: '2026-01-01T00:00:00Z', active: false, trial: true, price: 10000 };
    sessions.set({
      token: 't',
      user: { id: 'u', name: 'Ayah', email: 'a@x.id' },
      family: { name: 'Kami', inviteCode: 'ABCDEFGH', ownerId: 'u', members: [], subscription },
    });
    expect(store.canWrite()).toBe(false);
    expect(store.canAddCategory()).toBe(false);
    sessions.set(null);
    expect(store.canWrite()).toBe(true);
  });

  describe('tanpa jaringan', () => {
    const session = (id = 'u'): Session => ({
      token: `t-${id}`,
      user: { id, name: 'Ayah', email: 'a@x.id' },
      family: { name: 'Kami', inviteCode: 'ABCDEFGH', ownerId: 'u', members: [] },
    });
    const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));
    const offline = { status: 0, statusText: '' };
    let store: FinanceStore;
    let sessions: SessionStore;
    let http: HttpTestingController;

    const queue = async (t: Transaction): Promise<void> => {
      const saving = store.save(t);
      await settle();
      http.expectOne(`/api/v1/transactions/${t.id}`).error(new ProgressEvent('error'), offline);
      await saving;
    };
    const startSync = async (): Promise<void> => {
      void store.refresh();
      http.match('/api/v1/me').forEach((r) => r.flush(sessions.session()));
      await settle();
    };

    beforeEach(() => {
      store = TestBed.inject(FinanceStore);
      sessions = TestBed.inject(SessionStore);
      http = TestBed.inject(HttpTestingController);
      sessions.set(session());
    });

    it('menyimpan catatan baru di perangkat, lalu mengirimnya sekali saat tersambung', async () => {
      await queue(tx({ id: 'a' }));
      await queue(tx({ id: 'b', type: 'income', categoryId: 'gaji', amount: 5000 }));
      expect(store.pendingCount()).toBe(2);
      expect(store.balance()).toBe(4000);
      expect(localStorage.getItem(OUTBOX_KEY)).toContain('"b"');

      await startSync();
      http.expectOne('/api/v1/transactions/a').flush(null);
      await settle();
      http.expectOne('/api/v1/transactions/b').flush(null);
      await settle();
      expect(store.pendingCount()).toBe(0);
      // Tetap tampil sebelum data server diterima
      expect(store.balance()).toBe(4000);
      expect(localStorage.getItem(OUTBOX_KEY)).toBe('[]');
    });

    it('catatan yang ditolak server tidak hilang dan tidak menahan yang lain', async () => {
      await queue(tx({ id: 'a' }));
      await queue(tx({ id: 'b' }));
      await startSync();
      http
        .expectOne('/api/v1/transactions/a')
        .flush({ message: 'Kategori tidak sesuai' }, { status: 400, statusText: 'Bad Request' });
      await settle();
      http.expectOne('/api/v1/transactions/b').flush(null);
      await settle();
      expect(store.pending('a')?.error).toBe('Kategori tidak sesuai');
      expect(store.pending('b')).toBeUndefined();
    });

    it('catatan antrean bisa diubah dan dihapus sebelum terkirim', async () => {
      await queue(tx({ id: 'a' }));
      await queue(tx({ id: 'a', amount: 7000 }));
      expect(store.transactions().map((t) => t.amount)).toEqual([7000]);
      const removing = store.remove('a');
      await settle();
      http.expectOne('/api/v1/transactions/a').error(new ProgressEvent('error'), offline);
      await removing;
      expect(store.transactions()).toEqual([]);
    });

    it('perubahan saat catatan sedang dikirim tidak hilang', async () => {
      await queue(tx({ id: 'a' }));
      await startSync();
      const old = http.expectOne('/api/v1/transactions/a');
      const saving = store.save(tx({ id: 'a', amount: 9000 }));
      old.flush(null);
      await settle();
      const latest = http.expectOne('/api/v1/transactions/a');
      expect(latest.request.body.amount).toBe(9000);
      latest.error(new ProgressEvent('error'), offline);
      await saving;
      expect(store.pending('a')?.transaction.amount).toBe(9000);
    });

    it('antrean tidak terlihat atau terkirim lewat akun lain', async () => {
      await queue(tx({ id: 'a' }));
      sessions.set(session('lain'));
      expect(store.pendingCount()).toBe(0);
      await startSync();
      http.expectNone('/api/v1/transactions/a');
      sessions.set(session());
      expect(store.pendingCount()).toBe(1);
    });

    it('penolakan server saat menyimpan tetap menjadi error, bukan antrean', async () => {
      const saving = store.save(tx({ id: 'a' }));
      http
        .expectOne('/api/v1/transactions/a')
        .flush({ message: 'Internal server error' }, { status: 500, statusText: 'Error' });
      await expect(saving).rejects.toBeTruthy();
      expect(store.pendingCount()).toBe(0);
    });
  });
});
