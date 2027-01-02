import { Component, computed, inject } from '@angular/core';
import { IonButton, IonIcon, IonItem, IonLabel, IonList, ToastController } from '@ionic/angular';

// import { AccountService } from '../core/account.service';
import { DONATION } from '../core/donation';
import { FinanceStore } from '../core/finance.store';
// Pembayaran Midtrans dinonaktifkan, diganti link donasi untuk developer
// import { rupiah } from '../core/format';
// import { errorMessage } from '../core/session';

const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

@Component({
  selector: 'app-subscription',
  imports: [IonList, IonItem, IonLabel, IonIcon, IonButton],
  template: `
    <!-- Hanya tampil bila server mengaktifkan langganan (SUBSCRIPTION_ENABLED) -->
    @if (store.subscription(); as sub) {
      <h2 class="section">Langganan Keluarga</h2>
      <ion-list [inset]="true">
        <ion-item>
          <ion-label class="ion-text-wrap">
            <h3 [class.expense]="!sub.active">{{ title() }}</h3>
            <p>{{ sub.active ? 'Berlaku sampai' : 'Berakhir' }} {{ until() }}</p>
            @if (!sub.active) {
              <p>Data keluarga tetap bisa dilihat, tetapi tidak bisa ditambah atau diubah.</p>
            }
          </ion-label>
        </ion-item>
        <!-- Pembayaran Midtrans dinonaktifkan
        @if (store.familyAccess()) {
          <ion-item button [detail]="false" [disabled]="busy()" (click)="check()">
            <ion-icon slot="start" name="refresh-outline" aria-hidden="true"></ion-icon>
            <ion-label>Cek status pembayaran</ion-label>
          </ion-item>
        }
        -->
      </ion-list>
      <!-- Pembayaran Midtrans dinonaktifkan
      @if (store.familyAccess()) {
        <div class="ion-padding-horizontal">
          <ion-button expand="block" [disabled]="busy()" (click)="pay()">
            {{ sub.active ? 'Perpanjang' : 'Bayar' }} {{ rupiah(sub.price) }}
          </ion-button>
        </div>
      } @else {
        <p class="hint ion-padding-horizontal">Pembayaran dilakukan oleh pengelola keluarga atau pasangannya.</p>
      }
      -->
    }
    @if (donation.url || donation.accounts.length) {
      <section class="donation" aria-labelledby="donation-title">
        <header>
          <span class="heart" aria-hidden="true"><ion-icon name="heart"></ion-icon></span>
          <div>
            <h2 id="donation-title">Suka dengan aplikasi ini?</h2>
            <p>Dukung developer lewat donasi sukarela.</p>
          </div>
        </header>
        @for (account of donation.accounts; track account.number) {
          <div class="account">
            <div>
              <small>{{ account.bank }} · a.n. {{ account.holder }}</small>
              <strong>{{ account.number }}</strong>
            </div>
            <ion-button size="small" aria-label="Salin nomor rekening" (click)="copy(account.number)">
              <ion-icon slot="start" name="copy-outline" aria-hidden="true"></ion-icon>
              Salin
            </ion-button>
          </div>
        }
        @if (donation.url) {
          <ion-button expand="block" [href]="donation.url" target="_blank" rel="noopener noreferrer">
            <ion-icon slot="start" name="heart" aria-hidden="true"></ion-icon>
            Donasi untuk Developer
          </ion-button>
        }
      </section>
    }
  `,
})
export class SubscriptionComponent {
  readonly store = inject(FinanceStore);
  readonly donation = DONATION;
  // private readonly account = inject(AccountService);
  private readonly toasts = inject(ToastController);
  // readonly rupiah = rupiah;
  // readonly busy = signal(false);

  readonly title = computed(() => {
    const sub = this.store.subscription();
    if (!sub?.active) {
      return 'Langganan habis';
    }
    return sub.trial ? 'Masa coba gratis' : 'Aktif';
  });

  readonly until = computed(() => {
    const date = this.store.subscription()?.activeUntil;
    return date ? dateFormat.format(new Date(date)) : '';
  });

  // Pembayaran Midtrans dinonaktifkan
  // constructor() {
  //   // Midtrans mengembalikan ke sini dengan ?order_id=… setelah membayar
  //   if (new URLSearchParams(location.search).has('order_id')) {
  //     history.replaceState(history.state, '', location.pathname);
  //     void this.check();
  //   }
  // }

  // async pay(): Promise<void> {
  //   await this.run(async () => location.assign(await this.account.checkout()));
  // }

  // async check(): Promise<void> {
  //   await this.run(async () => {
  //     const paid = await this.account.syncPayment();
  //     await this.notify(paid ? 'Pembayaran diterima, terima kasih!' : 'Pembayaran belum diterima');
  //   });
  // }

  // private async run(action: () => Promise<void>): Promise<void> {
  //   if (this.busy()) {
  //     return;
  //   }
  //   this.busy.set(true);
  //   try {
  //     await action();
  //   } catch (error) {
  //     await this.notify(errorMessage(error));
  //   } finally {
  //     this.busy.set(false);
  //   }
  // }

  async copy(number: string): Promise<void> {
    // Clipboard hanya tersedia di HTTPS / localhost
    try {
      await navigator.clipboard.writeText(number);
      await this.notify('Nomor rekening disalin');
    } catch {
      await this.notify(`Nomor rekening: ${number}`);
    }
  }

  private async notify(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: 2500, position: 'top' });
    await toast.present();
  }
}
