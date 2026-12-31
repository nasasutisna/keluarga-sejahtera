import { Component, computed, inject, input } from '@angular/core';
import { IonItem, IonLabel, IonList, IonNote } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { dayLabel, rupiah } from '../core/format';
import { ALLOWANCE } from '../core/models';
import type { Category, Transaction } from '../core/models';

import { TransactionService } from './transaction.service';

@Component({
  selector: 'app-transaction-list',
  imports: [IonList, IonItem, IonLabel, IonNote],
  template: `
    <ion-list class="transactions" [inset]="true">
      @for (group of groups(); track group.date) {
        <h3 class="day">{{ day(group.date) }}</h3>
        @for (t of group.items; track t.id) {
          <ion-item lines="none" [button]="editable(t)" [detail]="false" (click)="open(t)">
            <span class="emoji" slot="start" aria-hidden="true">{{ category(t)?.icon }}</span>
            <ion-label>
              <h4>{{ title(t) }}</h4>
              @if (detail(t); as text) {
                <p>{{ text }}</p>
              }
              @if (store.pending(t.id); as entry) {
                <p class="pending">{{ entry.error ? 'Gagal dikirim · ' + entry.error : 'Menunggu koneksi' }}</p>
              }
            </ion-label>
            <ion-note slot="end" [class]="t.type">
              {{ t.type === 'income' ? '+' : '-' }} {{ rupiah(t.amount) }}
            </ion-note>
          </ion-item>
        }
      }
    </ion-list>
  `,
})
export class TransactionListComponent {
  readonly items = input.required<Transaction[]>();
  /** Daftar sudah urut tanggal, jadi cukup digabung dengan tetangganya */
  readonly groups = computed(() => {
    const groups: { date: string; items: Transaction[] }[] = [];
    for (const t of this.items()) {
      const last = groups.at(-1);
      if (last?.date === t.date) {
        last.items.push(t);
      } else {
        groups.push({ date: t.date, items: [t] });
      }
    }
    return groups;
  });
  private readonly transactions = inject(TransactionService);
  readonly store = inject(FinanceStore);
  readonly rupiah = rupiah;
  readonly day = dayLabel;
  readonly category = (t: Transaction): Category | undefined => this.store.findCategory(t.categoryId);

  title(t: Transaction): string {
    if (t.categoryId === ALLOWANCE) {
      return `Jatah ${t.recipientName ?? 'anggota'}`;
    }
    return this.category(t)?.name ?? '';
  }

  detail(t: Transaction): string {
    // Rincian panjang cukup baris pertamanya; lengkapnya terlihat saat dibuka
    const [first, ...rest] = t.note.split('\n');
    return [rest.length ? `${first} …` : first, t.authorName && `oleh ${t.authorName}`].filter(Boolean).join(' · ');
  }

  editable(t: Transaction): boolean {
    return (
      !t.readonly && this.store.canWrite() && (t.categoryId !== ALLOWANCE || !this.store.cloud() || this.store.isHead())
    );
  }

  open(t: Transaction): void {
    if (this.editable(t)) {
      void this.transactions.open(t.type, t);
    }
  }
}
