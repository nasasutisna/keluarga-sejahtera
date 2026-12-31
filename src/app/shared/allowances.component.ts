import { Component, computed, inject, signal } from '@angular/core';
import { AlertController, IonButton, IonCard, IonCardContent, ToastController } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { formatAmount, parseAmount, rupiah } from '../core/format';
import { SessionStore, errorMessage, memberStatus } from '../core/session';

@Component({
  selector: 'app-allowances',
  imports: [IonCard, IonCardContent, IonButton],
  template: `
    @if (store.cloud()) {
      <h2 class="section">Jatah Bulanan Anggota</h2>
      <p class="hint ion-padding-horizontal">
        {{
          store.isHead()
            ? 'Atur nominalnya, lalu tekan Berikan saat uang diserahkan.'
            : 'Jatah diatur oleh kepala keluarga.'
        }}
      </p>
      <div class="allowances">
        @for (row of rows(); track row.id) {
          <ion-card>
            <ion-card-content>
              <div class="who">
                <span class="avatar" aria-hidden="true">{{ row.name.charAt(0).toUpperCase() }}</span>
                <div>
                  <h3>{{ row.name }}</h3>
                  <p>{{ row.status }}</p>
                </div>
                @if (store.isHead() && !store.expired()) {
                  <ion-button
                    fill="clear"
                    size="small"
                    [attr.aria-label]="'Atur jatah ' + row.name"
                    (click)="edit(row)"
                  >
                    Atur
                  </ion-button>
                }
              </div>
              <dl>
                <div>
                  <dt>Jatah per bulan</dt>
                  <dd [class.none]="!row.amount">{{ row.amount ? rupiah(row.amount) : 'Belum diatur' }}</dd>
                </div>
                <div>
                  <dt>Diberikan bulan ini</dt>
                  <dd [class.income]="row.given" [class.none]="!row.given">
                    {{ row.given ? '✓ ' + rupiah(row.given) : 'Belum' }}
                  </dd>
                </div>
              </dl>
              @if (store.isHead() && !store.expired() && row.amount && !row.given) {
                <ion-button expand="block" [disabled]="busy()" (click)="give(row.id)">
                  Berikan {{ rupiah(row.amount) }}
                </ion-button>
              }
            </ion-card-content>
          </ion-card>
        }
      </div>
    }
  `,
})
export class AllowancesComponent {
  readonly store = inject(FinanceStore);
  private readonly sessions = inject(SessionStore);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  readonly rupiah = rupiah;
  readonly busy = signal(false);

  readonly rows = computed(() => {
    const session = this.sessions.session();
    const members = session?.family?.members ?? [];
    return members
      .filter((m) => this.store.isHead() || m.id === session?.user.id)
      .map((m) => ({
        ...m,
        status: memberStatus(m, session?.family?.ownerId ?? ''),
        amount: this.store.allowances()[m.id] ?? 0,
        given: this.store.givenAllowances()[m.id] ?? 0,
      }));
  });

  async edit(row: { id: string; name: string; amount: number }): Promise<void> {
    if (!this.store.isHead()) {
      return;
    }
    const alert = await this.alerts.create({
      header: `Jatah ${row.name}`,
      message: 'Nominal per bulan (Rp). Kosongkan untuk menghapus.',
      inputs: [
        {
          name: 'amount',
          type: 'text',
          value: formatAmount(row.amount),
          attributes: { inputmode: 'numeric' },
          placeholder: 'contoh: 500.000',
        },
      ],
      buttons: [
        { text: 'Batal', role: 'cancel' },
        {
          text: 'Simpan',
          handler: (value: { amount: string }) => {
            void this.run(() => this.store.setAllowance(row.id, parseAmount(value.amount)), 'Jatah disimpan');
          },
        },
      ],
    });
    await alert.present();
  }

  give(id: string): void {
    void this.run(() => this.store.giveAllowance(id), 'Jatah tercatat');
  }

  private async run(action: () => Promise<void>, success: string): Promise<void> {
    this.busy.set(true);
    let message = success;
    try {
      await action();
    } catch (error) {
      message = errorMessage(error);
    }
    this.busy.set(false);
    const toast = await this.toasts.create({ message, duration: 2000, position: 'top' });
    await toast.present();
  }
}
