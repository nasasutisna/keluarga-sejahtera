import { Component, inject } from '@angular/core';

import { FinanceStore } from '../core/finance.store';

@Component({
  selector: 'app-wallet-switcher',
  template: `
    @if (store.wallets().length) {
      <div class="wallets" role="group" aria-label="Pilih dompet">
        @for (w of store.wallets(); track w.id) {
          <button
            type="button"
            [class.selected]="w.id === store.wallet()"
            [attr.aria-pressed]="w.id === store.wallet()"
            (click)="store.selectWallet(w.id)"
          >
            {{ w.name }}
          </button>
        }
      </div>
    }
  `,
})
export class WalletSwitcherComponent {
  readonly store = inject(FinanceStore);
}
