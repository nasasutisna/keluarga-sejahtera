import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import type { Transaction, TransactionType } from '../core/models';

import { AddMenuComponent } from './add-menu.component';
import { TransactionFormComponent } from './transaction-form.component';

@Injectable({ providedIn: 'root' })
export class TransactionService {
  private readonly modals = inject(ModalController);
  private readonly store = inject(FinanceStore);

  private choosing = false;

  /** Menanyakan masuk atau keluar dulu, lalu membuka form */
  async choose(): Promise<void> {
    // Ketukan ganda tidak membuka dua panel
    if (this.choosing) {
      return;
    }
    this.choosing = true;
    try {
      const modal = await this.modals.create({ component: AddMenuComponent, cssClass: 'sheet-modal' });
      await modal.present();
      const { data, role } = await modal.onDidDismiss<TransactionType>();
      if (role === 'choose' && data) {
        await this.open(data);
      }
    } finally {
      this.choosing = false;
    }
  }

  async open(type: TransactionType, existing?: Transaction): Promise<void> {
    const modal = await this.modals.create({
      component: TransactionFormComponent,
      // Dompet dikunci saat form dibuka
      componentProps: { type, existing, wallet: existing?.ownerId ?? this.store.wallet() },
    });
    await modal.present();
  }
}
