import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { environment } from '../../environments/environment';

import { AccountService, isForbidden } from './account.service';
import { shiftMonth, toDateString } from './format';
import { ALLOWANCE, allCategories } from './models';
import type { Budgets, Category, CustomCategory, FinanceData, Transaction } from './models';
import { Outbox } from './outbox';
import type { OutboxEntry } from './outbox';
import { ROLES, SessionStore, errorMessage, isUnreachable } from './session';

export const STORAGE_KEY = 'keuangan-keluarga:v1';

/** Seberapa sering mengambil catatan anggota keluarga lain */
const SYNC_MS = 20_000;

/** Sinyal buruk: lewat dari ini catatan baru disimpan dulu di perangkat */
const SEND_TIMEOUT_MS = 10_000;

const emptyData = (): FinanceData => ({ transactions: [], budgets: {} });

const isAmount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

function isTransaction(t: Transaction, categories: Category[]): boolean {
  return (
    !!t &&
    typeof t.id === 'string' &&
    typeof t.note === 'string' &&
    typeof t.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(t.date) &&
    isAmount(t.amount) &&
    categories.find((c) => c.id === t.categoryId)?.type === t.type
  );
}

/** Melempar error bila isi file bukan data aplikasi ini */
export function parseData(json: string): FinanceData {
  const data = JSON.parse(json) as FinanceData;
  const custom = data?.categories ?? [];
  const isCustom = (c: CustomCategory): boolean =>
    !!c && /^k-[a-z0-9]{1,30}$/.test(c.id) && typeof c.name === 'string' && typeof c.icon === 'string';
  if (!Array.isArray(custom) || !custom.every(isCustom)) {
    throw new Error('Format data tidak dikenali');
  }
  const categories = allCategories(custom);
  if (
    !Array.isArray(data?.transactions) ||
    !data.transactions.every((t) => isTransaction(t, categories)) ||
    !data.budgets ||
    !Object.values(data.budgets).every(isAmount)
  ) {
    throw new Error('Format data tidak dikenali');
  }
  const result = { transactions: data.transactions, budgets: data.budgets };
  return custom.length ? { ...result, categories: custom } : result;
}

@Injectable({ providedIn: 'root' })
export class FinanceStore {
  private readonly http = inject(HttpClient);
  private readonly sessions = inject(SessionStore);
  private readonly account = inject(AccountService);
  private readonly outbox = inject(Outbox);
  private readonly api = environment.apiUrl;

  /** Data di perangkat (mode tanpa login) */
  private readonly localData = signal<FinanceData>(this.load());
  /** Data server, ditandai token pemiliknya. Tidak pernah ditulis ke perangkat. */
  private readonly remoteData = signal<{ token: string; data: FinanceData } | null>(null);
  private requestNumber = 0;
  private flushing: Promise<void> | null = null;

  readonly cloud = this.sessions.cloud;
  readonly syncError = signal('');
  readonly localCount = computed(() => this.localData().transactions.length);

  private readonly remote = computed(() => {
    const remote = this.remoteData();
    return remote && remote.token === this.sessions.token() ? remote.data : emptyData();
  });

  /** Data server ditambah catatan yang belum terkirim */
  private readonly data = computed((): FinanceData => {
    if (!this.cloud()) {
      return this.localData();
    }
    const remote = this.remote();
    const pending = this.outbox.entries();
    if (!pending.length) {
      return remote;
    }
    const ids = new Set(pending.map((e) => e.transaction.id));
    const categories = [...(remote.categories ?? [])];
    for (const { category } of pending) {
      if (category && !categories.some((c) => c.id === category.id)) {
        categories.push(category);
      }
    }
    return {
      ...remote,
      categories,
      transactions: [...pending.map((e) => e.transaction), ...remote.transactions.filter((t) => !ids.has(t.id))],
    };
  });

  /** Jumlah catatan yang menunggu dikirim ke server */
  readonly pendingCount = computed(() => this.outbox.entries().length);

  /** Bulan yang sedang dilihat, format YYYY-MM */
  readonly month = signal(toDateString(new Date()).slice(0, 7));

  private readonly me = computed(() => this.sessions.session()?.user.id ?? '');
  readonly isHead = computed(() => this.cloud() && this.sessions.session()?.family?.ownerId === this.me());

  /** false untuk anak / anggota yang statusnya belum ditetapkan */
  readonly familyAccess = computed(() => !this.cloud() || this.sessions.session()?.family?.access !== false);

  readonly subscription = computed(() => this.sessions.session()?.family?.subscription);
  /** Langganan habis = data keluarga hanya bisa dibaca. Mode lokal selalu gratis. */
  readonly expired = computed(() => this.subscription()?.active === false);

  /** Menambah kategori: pengelola keluarga, suami, atau istri */
  readonly canAddCategory = computed(() => this.cloud() && this.familyAccess() && !this.expired());

  /** Dompet yang bisa dilihat: keluarga, milik sendiri, dan (pengelola keluarga) milik anggota */
  readonly wallets = computed(() => {
    const family = this.sessions.session()?.family;
    if (!family) {
      return [];
    }
    if (!this.familyAccess()) {
      return [{ id: this.me(), name: 'Saya' }];
    }
    const others = this.isHead() ? family.members.filter((m) => m.id !== this.me()) : [];
    return [{ id: '', name: 'Keluarga' }, { id: this.me(), name: 'Saya' }, ...others];
  });

  /** Tulisan di tab dompet: "Pribadi" untuk milik sendiri, status anggota lain bila sudah diatur, selain itu namanya */
  readonly walletTabs = computed(() => {
    const members = this.sessions.session()?.family?.members ?? [];
    const wallets = this.wallets().map(({ id, name }) => {
      if (id && id === this.me()) {
        return { id, name: 'Pribadi' };
      }
      const member = members.find((m) => m.id === id);
      // "Lainnya" tidak menjelaskan dompet siapa, jadi tetap memakai nama
      const role = member?.role === 'lainnya' ? undefined : ROLES.find((r) => r.id === member?.role)?.name;
      return { id, name, role, memberName: member?.name };
    });
    return wallets.map(({ id, name, role, memberName }) => {
      // Mis. dua anak: nama ditambahkan agar tabnya bisa dibedakan
      const shared = wallets.filter((w) => w.role === role).length > 1;
      return { id, label: !role ? name : shared ? `${role} · ${memberName}` : role };
    });
  });

  private readonly selectedWallet = signal('');
  /** '' = dompet keluarga */
  readonly wallet = computed(() => {
    if (!this.familyAccess()) {
      return this.me();
    }
    return this.wallets().some((w) => w.id === this.selectedWallet()) ? this.selectedWallet() : '';
  });
  readonly canWrite = computed(() => !this.expired() && (!this.wallet() || this.wallet() === this.me()));

  private readonly familyTransactions = computed(() => this.data().transactions.filter((t) => !t.ownerId));

  /** Catatan pada dompet yang sedang dilihat */
  readonly transactions = computed(() => {
    const wallet = this.wallet();
    if (!wallet) {
      return this.familyTransactions();
    }
    const received = this.familyTransactions()
      .filter((t) => t.categoryId === ALLOWANCE && t.recipientId === wallet)
      .map((t): Transaction => ({ ...t, type: 'income', categoryId: 'jatah-masuk', readonly: true }));
    return [...this.data().transactions.filter((t) => t.ownerId === wallet), ...received];
  });

  readonly allowances = computed(() => this.data().allowances ?? {});
  readonly budgets = computed(() => this.data().budgets);
  readonly categories = computed(() => allCategories(this.data().categories));

  readonly monthTransactions = computed(() =>
    this.transactions()
      .filter((t) => t.date.startsWith(this.month()))
      .sort((a, b) => b.date.localeCompare(a.date)),
  );

  readonly income = computed(() => this.total(this.monthTransactions(), 'income'));
  readonly expense = computed(() => this.total(this.monthTransactions(), 'expense'));

  /** Pemasukan dan pengeluaran 6 bulan sampai bulan yang dilihat */
  readonly monthlyTrend = computed(() => {
    const transactions = this.transactions();
    // Satu bulan ekstra di depan sebagai pembanding batang pertama
    const months = Array.from({ length: 7 }, (_, i) => shiftMonth(this.month(), i - 6)).map((month) => {
      const list = transactions.filter((t) => t.date.startsWith(month));
      return { month, income: this.total(list, 'income'), expense: this.total(list, 'expense') };
    });
    return months.slice(1).map((m, i) => ({
      ...m,
      incomeChange: m.income - months[i].income,
      expenseChange: m.expense - months[i].expense,
    }));
  });

  /** Sisa uang dari semua catatan sampai akhir bulan yang dilihat */
  readonly balance = computed(() => {
    const upTo = this.transactions().filter((t) => t.date.slice(0, 7) <= this.month());
    return this.total(upTo, 'income') - this.total(upTo, 'expense');
  });

  /** Pengeluaran bulan ini per kategori pada dompet yang dilihat */
  readonly spentByCategory = computed(() => this.byCategory(this.monthTransactions()));

  /** Untuk anggaran: selalu dompet keluarga */
  readonly familySpent = computed(() =>
    this.byCategory(this.familyTransactions().filter((t) => t.date.startsWith(this.month()))),
  );

  /** Jatah yang sudah diberikan ke tiap anggota pada bulan ini */
  readonly givenAllowances = computed(() => {
    const result: Record<string, number> = {};
    for (const t of this.familyTransactions()) {
      if (t.categoryId === ALLOWANCE && t.recipientId && t.date.startsWith(this.month())) {
        result[t.recipientId] = (result[t.recipientId] ?? 0) + t.amount;
      }
    }
    return result;
  });

  constructor() {
    const token = computed(() => (this.cloud() ? this.sessions.token() : null));
    effect(() => {
      token();
      untracked(() => {
        this.selectedWallet.set('');
        void this.refresh();
      });
    });
    const sync = (): void => {
      if (document.visibilityState === 'visible') {
        void this.refresh();
      }
    };
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    setInterval(sync, SYNC_MS);
  }

  changeMonth(step: number): void {
    this.month.update((m) => shiftMonth(m, step));
  }

  selectWallet(id: string): void {
    this.selectedWallet.set(id);
  }

  async setAllowance(userId: string, amount: number): Promise<void> {
    await this.send(this.http.put(`${this.api}/allowances/${userId}`, { amount }));
  }

  /** Catat penyerahan jatah bulan yang sedang dilihat */
  async giveAllowance(userId: string): Promise<void> {
    const amount = this.allowances()[userId];
    if (!amount) {
      return;
    }
    const month = this.month();
    const today = toDateString(new Date());
    // ID tetap per anggota per bulan: ketuk ganda / dua HP tidak membuat catatan ganda
    let id = `jatah-${userId}-${month}`;
    if (this.data().transactions.some((t) => t.id === id)) {
      id = `${Date.now()}-${userId}`;
    }
    await this.save({
      id,
      type: 'expense',
      categoryId: ALLOWANCE,
      recipientId: userId,
      amount,
      date: today.startsWith(month) ? today : `${month}-01`,
      note: '',
    });
  }

  /** Ambil data terbaru dari server. Tidak melakukan apa pun di mode lokal. */
  async refresh(): Promise<void> {
    const token = this.sessions.token();
    const number = ++this.requestNumber;
    if (!this.cloud() || !token) {
      this.syncError.set('');
      return;
    }
    try {
      // Profil ikut diperbarui: anggota baru, kode undangan, atau dikeluarkan
      await this.account.refresh();
      if (!this.cloud()) {
        return;
      }
      await this.flush();
      const data = await firstValueFrom(this.http.get<FinanceData>(`${this.api}/data`));
      // Hanya pakai balasan paling baru
      if (number === this.requestNumber) {
        this.remoteData.set({ token, data });
        this.syncError.set('');
      }
    } catch (error) {
      if (isForbidden(error)) {
        await this.account.refresh().catch(() => undefined);
      } else if (number === this.requestNumber) {
        this.syncError.set(errorMessage(error));
      }
    }
  }

  /** undefined = sudah di server */
  pending(id: string): OutboxEntry | undefined {
    return this.cloud() ? this.outbox.find(id) : undefined;
  }

  /** Tambah baru, atau ubah bila id sudah ada. Catatan baru masuk antrean bila server tidak terjangkau. */
  async save(transaction: Transaction): Promise<void> {
    if (this.cloud()) {
      await this.saveRemote(transaction);
    } else {
      const others = this.localData().transactions.filter((t) => t.id !== transaction.id);
      this.commit({ ...this.localData(), transactions: [transaction, ...others] });
    }
    this.month.set(transaction.date.slice(0, 7));
  }

  async remove(id: string): Promise<void> {
    if (this.cloud()) {
      const entry = this.outbox.find(id);
      const onServer = this.remote().transactions.some((t) => t.id === id);
      if (entry) {
        this.outbox.remove(entry);
        // Mungkin sedang dikirim; hapus di server harus terjadi sesudahnya
        await this.flushing;
      }
      try {
        await this.send(this.http.delete(`${this.api}/transactions/${id}`));
      } catch (error) {
        // Belum pernah terkirim: cukup dihapus dari perangkat
        if (!entry || onServer || !isUnreachable(error)) {
          throw error;
        }
      }
      return;
    }
    const transactions = this.localData().transactions.filter((t) => t.id !== id);
    this.commit({ ...this.localData(), transactions });
  }

  findCategory(id: string): Category | undefined {
    return this.categories().find((c) => c.id === id);
  }

  async addCategory(name: string, icon: string): Promise<void> {
    await this.send(this.http.post(`${this.api}/categories`, { name, icon }));
  }

  /** Nilai 0 menghapus anggaran kategori tersebut */
  async setBudget(categoryId: string, amount: number): Promise<void> {
    if (this.cloud()) {
      await this.send(this.http.put(`${this.api}/budgets/${categoryId}`, { amount }));
      return;
    }
    const budgets: Budgets = { ...this.localData().budgets, [categoryId]: amount };
    if (!amount) {
      delete budgets[categoryId];
    }
    this.commit({ ...this.localData(), budgets });
  }

  /** Pindahkan catatan di perangkat ke keluarga, lalu kosongkan yang lokal */
  async uploadLocal(): Promise<void> {
    // Server akan melewati catatan keluarga, jadi jangan sampai data lokal terhapus
    if (!this.familyAccess()) {
      return;
    }
    const { transactions, budgets, categories } = this.localData();
    const current = await firstValueFrom(this.http.get<FinanceData>(`${this.api}/data`));
    // Anggaran yang sudah diatur keluarga tidak ditimpa
    const missing = Object.entries(budgets).filter(([id]) => !(id in current.budgets));
    const body = { transactions, categories, budgets: Object.fromEntries(missing) };
    await this.send(this.http.post(`${this.api}/data/import`, body));
    this.commit(emptyData());
  }

  /** Hanya menghapus data di perangkat, tidak pernah data keluarga */
  clear(): void {
    this.commit(emptyData());
  }

  private async saveRemote(transaction: Transaction): Promise<void> {
    const { id, categoryId, recipientId } = transaction;
    const members = this.sessions.session()?.family?.members;
    const entry: OutboxEntry = {
      scope: this.outbox.scope(),
      transaction: { ...transaction, recipientName: members?.find((m) => m.id === recipientId)?.name },
      category: this.data().categories?.find((c) => c.id === categoryId),
    };
    const queued = !!this.outbox.find(id);
    // Mengubah catatan yang sudah di server tidak diantrekan: bisa menimpa perubahan anggota lain
    const isNew = queued || !this.remote().transactions.some((t) => t.id === id);
    if (queued) {
      // Perbarui antrean dulu agar versi lama tidak terkirim belakangan
      this.outbox.put(entry);
      await this.flushing;
    }
    try {
      await this.put(entry.transaction);
    } catch (error) {
      if (!isNew || !isUnreachable(error)) {
        throw error;
      }
      this.outbox.put(entry);
      return;
    }
    if (queued) {
      this.outbox.settle(entry);
    }
    await this.refresh();
  }

  private async put(transaction: Transaction): Promise<void> {
    const { id, type, amount, categoryId, date, note, ownerId, recipientId } = transaction;
    const body = { type, amount, categoryId, date, note, ownerId: ownerId ?? '', recipientId };
    const token = this.sessions.token();
    await firstValueFrom(this.http.put(`${this.api}/transactions/${id}`, body).pipe(timeout(SEND_TIMEOUT_MS)));
    // Langsung tampil sebagai data server, tanpa menunggu pengambilan data berikutnya
    if (token && token === this.sessions.token()) {
      const data = this.remote();
      const old = data.transactions.find((t) => t.id === id);
      const others = data.transactions.filter((t) => t.id !== id);
      this.remoteData.set({ token, data: { ...data, transactions: [{ ...old, ...transaction }, ...others] } });
    }
  }

  /** Kirim antrean satu per satu. Aman diulang karena id catatan tetap. */
  private flush(): Promise<void> {
    this.flushing ??= this.sendPending().finally(() => (this.flushing = null));
    return this.flushing;
  }

  private async sendPending(): Promise<void> {
    const token = this.sessions.token();
    if (this.expired()) {
      return;
    }
    for (const { transaction } of this.outbox.entries()) {
      // Ambil versi terbaru: bisa saja diubah / dihapus selagi yang lain dikirim
      const entry = this.outbox.find(transaction.id);
      if (this.sessions.token() !== token) {
        return;
      }
      if (!entry) {
        continue;
      }
      try {
        await this.put(entry.transaction);
        this.outbox.settle(entry);
      } catch (error) {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        if (isUnreachable(error) || status === 401 || status === 429) {
          throw error;
        }
        // Ditolak server: tandai, dan jangan menahan catatan lain
        this.outbox.settle(entry, errorMessage(error));
      }
    }
  }

  private async send(request: ReturnType<HttpClient['get']>): Promise<void> {
    await firstValueFrom(request);
    await this.refresh();
  }

  private byCategory(list: Transaction[]): Record<string, number> {
    const result: Record<string, number> = {};
    for (const t of list) {
      if (t.type === 'expense') {
        result[t.categoryId] = (result[t.categoryId] ?? 0) + t.amount;
      }
    }
    return result;
  }

  private total(list: Transaction[], type: Transaction['type']): number {
    return list.reduce((sum, t) => (t.type === type ? sum + t.amount : sum), 0);
  }

  private commit(data: FinanceData): void {
    // Simpan dulu: bila penyimpanan gagal, tampilan tidak boleh seolah berhasil
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    this.localData.set(data);
  }

  private load(): FinanceData {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        return parseData(raw);
      } catch {
        // Amankan data rusak agar tidak tertimpa
        localStorage.setItem(`${STORAGE_KEY}:rusak`, raw);
      }
    }
    return emptyData();
  }
}
