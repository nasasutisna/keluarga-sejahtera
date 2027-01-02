import { Component, computed, inject, signal } from '@angular/core';
import { IonButton, IonCard, IonCardContent, IonSpinner, ModalController, ToastController } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { rupiah } from '../core/format';
import { SessionStore, errorMessage, memberStatus } from '../core/session';

import { AmountFormComponent } from './amount-form.component';
import type { AmountFormProps } from './amount-form.component';

@Component({
  selector: 'app-allowances',
  imports: [IonCard, IonCardContent, IonButton, IonSpinner],
  template: `
    @if (store.cloud()) {
      <h2 class="section">Jatah Bulanan Anggota</h2>
      <p class="hint ion-padding-horizontal">
        {{
          store.isHead()
            ? 'Atur nominalnya, lalu tekan Berikan saat uang diserahkan.'
            : 'Jatah diatur oleh pengelola keluarga.'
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
                <ion-button expand="block" [disabled]="!!loading()" (click)="give(row.id)">
                  @if (loading() === row.id) {
                    <ion-spinner name="crescent"></ion-spinner>
                  } @else {
                    Berikan {{ rupiah(row.amount) }}
                  }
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
  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);
  readonly rupiah = rupiah;
  /** ID anggota yang jatahnya sedang dicatat, kosong bila tidak ada */
  readonly loading = signal('');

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

  async edit(row: { id: string; name: string; status: string; amount: number }): Promise<void> {
    if (!this.store.isHead()) {
      return;
    }
    const componentProps: AmountFormProps = {
      icon: row.name.charAt(0).toUpperCase(),
      heading: row.name,
      subtitle: row.status,
      label: 'Jatah per bulan',
      current: row.amount,
      hint: 'Tekan Berikan setelah uangnya diserahkan agar tercatat.',
      removeText: 'Hapus jatah',
      save: (amount) => this.store.setAllowance(row.id, amount),
    };
    const modal = await this.modals.create({
      component: AmountFormComponent,
      componentProps,
      cssClass: 'sheet-modal',
    });
    await modal.present();
  }

  async give(id: string): Promise<void> {
    if (this.loading()) {
      return;
    }
    this.loading.set(id);
    let message = 'Jatah tercatat';
    try {
      await this.store.giveAllowance(id);
    } catch (error) {
      message = errorMessage(error);
    }
    this.loading.set('');
    const toast = await this.toasts.create({ message, duration: 2000, position: 'top' });
    await toast.present();
  }
}
