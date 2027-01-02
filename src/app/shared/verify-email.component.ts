import { Component, computed, inject, signal } from '@angular/core';
import { IonButton, IonIcon, IonSpinner, ModalController, ToastController } from '@ionic/angular';

import { AccountService } from '../core/account.service';
import type { Registration } from '../core/account.service';
import { errorMessage } from '../core/session';

/** Panel verifikasi email: akun baru dibuat setelah kode dari email dimasukkan */
@Component({
  selector: 'app-verify-email',
  imports: [IonButton, IonIcon, IonSpinner],
  template: `
    <div class="member-panel">
      <header>
        <div>
          <h2>Verifikasi email</h2>
          <p>Cek kotak masuk dan folder spam</p>
        </div>
        <button type="button" class="close" aria-label="Tutup" (click)="close()">
          <ion-icon name="close" aria-hidden="true"></ion-icon>
        </button>
      </header>

      <form novalidate (submit)="submit($event)">
        <p class="caption">Kami mengirim kode ke {{ registration.email }}. Akun dibuat setelah kode dimasukkan.</p>
        <label class="field">
          <span>Kode dari email</span>
          <input
            type="text"
            maxlength="12"
            autocomplete="one-time-code"
            autocapitalize="characters"
            [value]="code()"
            (input)="code.set(value($event))"
          />
        </label>

        <ion-button type="submit" expand="block" [disabled]="busy()">
          @if (loading() === 'submit') {
            <ion-spinner name="crescent"></ion-spinner>
          } @else {
            Verifikasi
          }
        </ion-button>
        <ion-button fill="clear" expand="block" [disabled]="busy()" (click)="resend()">
          @if (loading() === 'resend') {
            <ion-spinner name="crescent"></ion-spinner>
          } @else {
            Kirim ulang kode
          }
        </ion-button>
      </form>
    </div>
  `,
})
export class VerifyEmailComponent {
  // Diisi oleh ModalController lewat componentProps
  registration!: Registration;

  private readonly account = inject(AccountService);
  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);

  readonly code = signal('');
  /** Tombol yang sedang memproses, kosong bila tidak ada */
  readonly loading = signal('');
  readonly busy = computed(() => !!this.loading());

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  close(): Promise<boolean> {
    return this.modals.dismiss();
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.code().trim()) {
      await this.notify('Isi kode dari email');
      return;
    }
    await this.run('submit', async () => {
      const { email, password } = this.registration;
      await this.account.verifyEmail(email, password, this.code());
      await this.close();
      await this.notify('Email terverifikasi, Anda sudah masuk');
    });
  }

  resend(): Promise<void> {
    return this.run('resend', async () => {
      await this.account.register(this.registration);
      // Server tidak mengirim ulang dalam 60 detik sejak kiriman terakhir
      await this.notify('Cek email Anda. Kode baru bisa diminta tiap 1 menit');
    });
  }

  private async run(button: string, action: () => Promise<void>): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.loading.set(button);
    try {
      await action();
    } catch (error) {
      await this.notify(errorMessage(error));
    } finally {
      this.loading.set('');
    }
  }

  private async notify(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: 2500, position: 'top' });
    await toast.present();
  }
}
