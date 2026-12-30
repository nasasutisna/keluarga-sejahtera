import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import type { Transaction, TransactionType } from '../core/models';

import { TransactionFormComponent } from './transaction-form.component';

@Injectable({ providedIn: 'root' })
export class TransactionService {
  private readonly modals = inject(ModalController);
  private readonly store = inject(FinanceStore);

  async open(type: TransactionType, existing?: Transaction): Promise<void> {
    const modal = await this.modals.create({
      component: TransactionFormComponent,
      // Dompet dikunci saat form dibuka
      componentProps: { type, existing, wallet: existing?.ownerId ?? this.store.wallet() },
    });
    await modal.present();
  }
}
