import { Component, inject } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { TransactionService } from '../shared/transaction.service';

@Component({
  selector: 'app-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
  template: `
    <ion-tabs class="shell">
      <ion-tab-bar slot="bottom">
        <div class="brand">
          <img class="brand-mark" src="assets/brand/logo.svg" alt="" />
          <span><strong>Keluarga</strong><small>Sejahtera</small></span>
        </div>
        <ion-tab-button tab="beranda" href="/beranda">
          <ion-icon name="home"></ion-icon>
          <ion-label>Beranda</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="riwayat" href="/riwayat">
          <ion-icon name="list"></ion-icon>
          <ion-label>Riwayat</ion-label>
        </ion-tab-button>
        @if (store.canWrite()) {
          <button
            type="button"
            class="tab-add"
            aria-label="Tambah catatan"
            aria-haspopup="dialog"
            (click)="transactions.choose()"
          >
            <span class="plus" aria-hidden="true"><ion-icon name="add"></ion-icon></span>
            <span class="label">Tambah catatan</span>
          </button>
        }
        <ion-tab-button tab="anggaran" href="/anggaran">
          <ion-icon name="pie-chart"></ion-icon>
          <ion-label>Anggaran</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="pengaturan" href="/pengaturan">
          <ion-icon name="settings"></ion-icon>
          <ion-label>Pengaturan</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class TabsPage {
  readonly store = inject(FinanceStore);
  readonly transactions = inject(TransactionService);
}
