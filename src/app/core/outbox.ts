import { Injectable, computed, inject, signal } from '@angular/core';

import type { CustomCategory, Transaction } from './models';
import { SessionStore } from './session';

export const OUTBOX_KEY = 'keuangan-keluarga:antrean';

export interface OutboxEntry {
  /** Pencatat dan keluarganya: antrean tidak boleh terkirim lewat akun / keluarga lain */
  scope: string;
  transaction: Transaction;
  /** Kategori tambahan ikut disimpan agar namanya tetap tampil saat aplikasi dibuka tanpa jaringan */
  category?: CustomCategory;
  /** Alasan server menolak; catatan tetap disimpan agar bisa diperbaiki */
  error?: string;
}

const key = (e: OutboxEntry): string => `${e.scope}/${e.transaction.id}`;

/** Catatan baru yang belum sampai ke server, disimpan di perangkat */
@Injectable({ providedIn: 'root' })
export class Outbox {
  private readonly sessions = inject(SessionStore);
  private readonly all = signal<OutboxEntry[]>(this.load());

  readonly scope = computed(() => {
    const session = this.sessions.session();
    return session?.family ? `${session.user.id}@${session.family.ownerId}` : '';
  });

  /** Hanya milik akun yang sedang masuk */
  readonly entries = computed(() => this.all().filter((e) => e.scope === this.scope()));

  constructor() {
    window.addEventListener('storage', (event) => {
      if (event.key === OUTBOX_KEY || event.key === null) {
        this.all.set(this.load());
      }
    });
  }

  find(id: string): OutboxEntry | undefined {
    return this.entries().find((e) => e.transaction.id === id);
  }

  put(entry: OutboxEntry): void {
    this.update((list) =>
      list.some((e) => key(e) === key(entry)) ? list.map((e) => (key(e) === key(entry) ? entry : e)) : [...list, entry],
    );
  }

  remove(entry: OutboxEntry): void {
    this.update((list) => list.filter((e) => key(e) !== key(entry)));
  }

  /** Setelah dikirim. Bila sementara itu diubah / dihapus pengguna, hasil kiriman lama diabaikan. */
  settle(sent: OutboxEntry, error?: string): void {
    const same = (e: OutboxEntry): boolean =>
      key(e) === key(sent) && JSON.stringify(e.transaction) === JSON.stringify(sent.transaction);
    this.update((list) => (error ? list.map((e) => (same(e) ? { ...e, error } : e)) : list.filter((e) => !same(e))));
  }

  private update(change: (list: OutboxEntry[]) => OutboxEntry[]): void {
    // Baca ulang dari perangkat: tab lain mungkin baru menambah catatan
    const list = change(this.load());
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(list));
    this.all.set(list);
  }

  private load(): OutboxEntry[] {
    const raw = localStorage.getItem(OUTBOX_KEY);
    try {
      const list = JSON.parse(raw ?? '[]') as OutboxEntry[];
      if (Array.isArray(list) && list.every((e) => typeof e?.scope === 'string' && !!e.transaction?.id)) {
        return list;
      }
    } catch {
      // Ditangani di bawah
    }
    // Amankan data rusak agar tidak tertimpa
    localStorage.setItem(`${OUTBOX_KEY}:rusak`, raw ?? '');
    return [];
  }
}
