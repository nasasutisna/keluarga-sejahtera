import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { IonButton, IonIcon, IonSpinner, ModalController, ToastController } from '@ionic/angular';

import { AccountService } from '../core/account.service';
import { errorMessage } from '../core/session';

import { PasswordToggleComponent } from './password-toggle.component';

/** Panel lupa password: minta kode lewat email, lalu buat password baru */
@Component({
  selector: 'app-forgot-password',
  imports: [IonButton, IonIcon, IonSpinner, PasswordToggleComponent],
  template: `
    <div class="member-panel">
      <header>
        <div>
          <h2>Lupa password</h2>
          <p>{{ sent() ? 'Cek kotak masuk dan folder spam' : 'Kode reset dikirim ke email Anda' }}</p>
        </div>
        <button type="button" class="close" aria-label="Tutup" (click)="close()">
          <ion-icon name="close" aria-hidden="true"></ion-icon>
        </button>
      </header>

      <form novalidate (submit)="submit($event)">
        @if (!sent()) {
          <label class="field">
            <span>Email</span>
            <input type="email" autocomplete="email" [value]="address()" (input)="address.set(value($event))" />
          </label>
        } @else {
          <p class="caption">Bila {{ address() }} terdaftar, kami sudah mengirim kode ke sana.</p>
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
          <div class="password-field">
            <label class="field">
              <span>Password baru</span>
              <input
                #passwordInput
                type="password"
                maxlength="72"
                autocomplete="new-password"
                placeholder="minimal 8 karakter"
                [value]="password()"
                (input)="password.set(value($event))"
              />
            </label>
            <app-password-toggle [field]="passwordInput" />
          </div>
        }

        <ion-button type="submit" expand="block" [disabled]="busy()">
          @if (busy()) {
            <ion-spinner name="crescent"></ion-spinner>
          } @else {
            {{ sent() ? 'Ganti password' : 'Kirim kode' }}
          }
        </ion-button>
        @if (sent()) {
          <ion-button fill="clear" expand="block" [disabled]="busy()" (click)="sent.set(false)">
            Kirim ulang atau ganti email
          </ion-button>
        }
      </form>
    </div>
  `,
})
export class ForgotPasswordComponent implements OnInit {
  // Diisi oleh ModalController lewat componentProps
  email = '';

  private readonly account = inject(AccountService);
  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);

  readonly address = signal('');
  readonly code = signal('');
  readonly password = signal('');
  readonly sent = signal(false);
  readonly busy = signal(false);

  ngOnInit(): void {
    this.address.set(this.email);
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  close(): Promise<boolean> {
    return this.modals.dismiss();
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    const email = this.address().trim();
    if (!this.sent() && !email.includes('@')) {
      await this.notify('Isi email yang benar');
      return;
    }
    if (this.sent() && (!this.code().trim() || this.password().length < 8)) {
      await this.notify('Isi kode dan password baru minimal 8 karakter');
      return;
    }
    this.busy.set(true);
    try {
      if (!this.sent()) {
        await this.account.forgotPassword(email);
        this.sent.set(true);
      } else {
        await this.account.resetPassword(email, this.code(), this.password());
        await this.close();
        await this.notify('Password diganti, Anda sudah masuk');
      }
    } catch (error) {
      await this.notify(errorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async notify(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: 2500, position: 'top' });
    await toast.present();
  }
}
