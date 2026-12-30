import { Component, computed, inject, signal } from '@angular/core';
import {
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import type { TransactionType } from '../core/models';
import { MonthSwitcherComponent } from '../shared/month-switcher.component';
import { TransactionListComponent } from '../shared/transaction-list.component';
import { TransactionService } from '../shared/transaction.service';
import { WalletSwitcherComponent } from '../shared/wallet-switcher.component';

type Filter = TransactionType | 'all';

@Component({
  selector: 'app-history',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonFab,
    IonFabButton,
    IonIcon,
    WalletSwitcherComponent,
    MonthSwitcherComponent,
    TransactionListComponent,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>Riwayat</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="page history">
        <div class="filters">
          <app-wallet-switcher />
          <app-month-switcher />

          <ion-segment [value]="filter()" (ionChange)="setFilter($event)">
            <ion-segment-button value="all"><ion-label>Semua</ion-label></ion-segment-button>
            <ion-segment-button value="income"><ion-label>Masuk</ion-label></ion-segment-button>
            <ion-segment-button value="expense"><ion-label>Keluar</ion-label></ion-segment-button>
          </ion-segment>
        </div>

        @if (items().length) {
          <app-transaction-list [items]="items()" />
        } @else {
          <p class="empty">Tidak ada catatan.</p>
        }
      </div>

      @if (store.canWrite()) {
        <ion-fab slot="fixed" vertical="bottom" horizontal="end">
          <ion-fab-button
            aria-label="Catat pengeluaran"
            (click)="transactions.open(filter() === 'income' ? 'income' : 'expense')"
          >
            <ion-icon name="add"></ion-icon>
          </ion-fab-button>
        </ion-fab>
      }
    </ion-content>
  `,
})
export class HistoryPage {
  readonly store = inject(FinanceStore);
  readonly transactions = inject(TransactionService);
  readonly filter = signal<Filter>('all');

  readonly items = computed(() =>
    this.store.monthTransactions().filter((t) => this.filter() === 'all' || t.type === this.filter()),
  );

  setFilter(event: Event): void {
    this.filter.set((event as CustomEvent).detail.value as Filter);
  }
}
