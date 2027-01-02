import { Component, inject } from '@angular/core';
import { IonIcon, ModalController } from '@ionic/angular';

import type { TransactionType } from '../core/models';

/** Panel memilih jenis catatan baru, dibuka dari tombol + di navigasi */
@Component({
  selector: 'app-add-menu',
  imports: [IonIcon],
  template: `
    <div class="member-panel add-menu">
      <header>
        <div>
          <h2>Tambah catatan</h2>
          <p>Uangnya masuk atau keluar?</p>
        </div>
        <button type="button" class="close" aria-label="Tutup" (click)="close()">
          <ion-icon name="close" aria-hidden="true"></ion-icon>
        </button>
      </header>

      <button type="button" class="option in" (click)="choose('income')">
        <span class="symbol" aria-hidden="true"><ion-icon name="arrow-down"></ion-icon></span>
        <span class="text">
          <strong>Uang Masuk</strong>
          <small>Gaji, bonus, atau pemasukan lain</small>
        </span>
        <ion-icon class="go" name="chevron-forward" aria-hidden="true"></ion-icon>
      </button>
      <button type="button" class="option out" (click)="choose('expense')">
        <span class="symbol" aria-hidden="true"><ion-icon name="arrow-up"></ion-icon></span>
        <span class="text">
          <strong>Uang Keluar</strong>
          <small>Belanja, makan, tagihan, dan lainnya</small>
        </span>
        <ion-icon class="go" name="chevron-forward" aria-hidden="true"></ion-icon>
      </button>
    </div>
  `,
})
export class AddMenuComponent {
  private readonly modals = inject(ModalController);

  close(): Promise<boolean> {
    return this.modals.dismiss();
  }

  choose(type: TransactionType): Promise<boolean> {
    return this.modals.dismiss(type, 'choose');
  }
}
