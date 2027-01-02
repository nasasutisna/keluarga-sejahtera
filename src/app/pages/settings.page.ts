import { Component, inject } from '@angular/core';
import {
  AlertController,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { ThemeService } from '../core/theme.service';
import type { Theme } from '../core/theme.service';
import { AccountComponent } from '../shared/account.component';
import { SubscriptionComponent } from '../shared/subscription.component';

@Component({
  selector: 'app-settings',
  imports: [
    AccountComponent,
    SubscriptionComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonSelect,
    IonSelectOption,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>Pengaturan</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="page settings">
        <app-subscription />
        <app-account />

        <section>
          <h2 class="section">Tampilan</h2>
          <ion-list [inset]="true">
            <ion-item>
              <ion-icon slot="start" name="contrast-outline" aria-hidden="true"></ion-icon>
              <ion-select label="Tema" interface="popover" [value]="theme.theme()" (ionChange)="setTheme($event)">
                <ion-select-option value="light">Terang</ion-select-option>
                <ion-select-option value="dark">Gelap</ion-select-option>
                <ion-select-option value="system">Otomatis</ion-select-option>
              </ion-select>
            </ion-item>
          </ion-list>

          @if (!store.cloud()) {
            <h2 class="section">Data</h2>
            <ion-list [inset]="true">
              <ion-item button (click)="confirmClear()">
                <ion-icon slot="start" name="trash-outline" color="danger" aria-hidden="true"></ion-icon>
                <ion-label color="danger">
                  <h3>Hapus semua data</h3>
                </ion-label>
              </ion-item>
            </ion-list>
          }
        </section>
      </div>
    </ion-content>
  `,
})
export class SettingsPage {
  readonly store = inject(FinanceStore);
  readonly theme = inject(ThemeService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);

  setTheme(event: Event): void {
    this.theme.set((event as CustomEvent<{ value: Theme }>).detail.value);
  }

  confirmClear(): Promise<void> {
    return this.confirm('Hapus semua data?', 'Tindakan ini tidak bisa dibatalkan.', () => {
      this.store.clear();
      void this.notify('Semua data dihapus');
    });
  }

  private async confirm(header: string, message: string, onOk: () => void): Promise<void> {
    const alert = await this.alerts.create({
      header,
      message,
      buttons: [
        { text: 'Batal', role: 'cancel' },
        { text: 'Ya, lanjutkan', role: 'destructive', handler: onOk },
      ],
    });
    await alert.present();
  }

  private async notify(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: 2000, position: 'top' });
    await toast.present();
  }
}
