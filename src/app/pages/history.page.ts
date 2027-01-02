import { Component, computed, inject, signal } from '@angular/core';
import { IonContent, IonHeader, IonLabel, IonSegment, IonSegmentButton, IonTitle, IonToolbar } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import type { TransactionType } from '../core/models';
import { MonthSwitcherComponent } from '../shared/month-switcher.component';
import { TransactionListComponent } from '../shared/transaction-list.component';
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
    </ion-content>
  `,
})
export class HistoryPage {
  readonly store = inject(FinanceStore);
  readonly filter = signal<Filter>('all');

  readonly items = computed(() =>
    this.store.monthTransactions().filter((t) => this.filter() === 'all' || t.type === this.filter()),
  );

  setFilter(event: Event): void {
    this.filter.set((event as CustomEvent).detail.value as Filter);
  }
}
