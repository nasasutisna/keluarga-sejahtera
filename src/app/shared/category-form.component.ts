import { Component, inject, signal } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonInput,
  IonItem,
  IonList,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
  ToastController,
} from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { errorMessage } from '../core/session';

const ICONS = ['🏷️', '🐐', '🤝', '🚗', '✈️', '🕌', '👶', '🐱', '⚽', '📚', '👕', '🛠️', '🎂', '💳', '🛡️', '🌱'];

@Component({
  selector: 'app-category-form',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonList,
    IonItem,
    IonInput,
    IonFooter,
    IonSpinner,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>Kategori Baru</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="close()">Batal</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <ion-list>
        <ion-item>
          <ion-input
            label="Nama"
            placeholder="mis. Kurban"
            [maxlength]="30"
            (ionInput)="setName($event)"
            (keyup.enter)="save()"
          ></ion-input>
        </ion-item>
      </ion-list>

      <p class="hint">Pilih ikon</p>
      <div class="categories">
        @for (i of icons; track i) {
          <button
            type="button"
            [class.selected]="i === icon()"
            [attr.aria-pressed]="i === icon()"
            (click)="icon.set(i)"
          >
            <span>{{ i }}</span>
          </button>
        }
      </div>

      <p class="hint">Kategori ini dipakai seluruh keluarga untuk mencatat pengeluaran uang keluarga.</p>
    </ion-content>

    <ion-footer class="ion-padding">
      <ion-button expand="block" size="large" [disabled]="name().length < 2 || busy()" (click)="save()">
        @if (busy()) {
          <ion-spinner name="crescent"></ion-spinner>
        } @else {
          Simpan
        }
      </ion-button>
    </ion-footer>
  `,
})
export class CategoryFormComponent {
  private readonly store = inject(FinanceStore);
  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);

  readonly icons = ICONS;
  readonly icon = signal(ICONS[0]);
  readonly name = signal('');
  readonly busy = signal(false);

  setName(event: Event): void {
    this.name.set(String((event as CustomEvent).detail.value ?? '').trim());
  }

  close(): Promise<boolean> {
    return this.modals.dismiss();
  }

  async save(): Promise<void> {
    if (this.name().length < 2 || this.busy()) {
      return;
    }
    this.busy.set(true);
    let error = '';
    try {
      await this.store.addCategory(this.name(), this.icon());
    } catch (e) {
      error = errorMessage(e);
    }
    this.busy.set(false);
    const toast = await this.toasts.create({
      message: error || 'Kategori ditambahkan',
      color: error ? 'danger' : 'dark',
      duration: 2000,
      position: 'top',
    });
    await toast.present();
    if (!error) {
      await this.close();
    }
  }
}
