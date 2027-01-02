import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonList,
  IonRouterLink,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';

import { AccountService } from '../core/account.service';
import { toAvatar } from '../core/photo';
import { SessionStore, errorMessage } from '../core/session';
import { PasswordToggleComponent } from '../shared/password-toggle.component';

@Component({
  selector: 'app-profile',
  imports: [
    RouterLink,
    IonRouterLink,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonList,
    IonItem,
    IonInput,
    IonButton,
    IonSpinner,
    PasswordToggleComponent,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/pengaturan" text=""></ion-back-button>
        </ion-buttons>
        <ion-title>Profil</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="page settings">
        @if (session(); as current) {
          <section>
            <div class="profile-photo">
              <span class="avatar">
                @if (current.user.photo) {
                  <img [src]="current.user.photo" alt="Foto profil" />
                } @else {
                  {{ current.user.name.charAt(0).toUpperCase() }}
                }
              </span>
              <h2>{{ current.user.name }}</h2>
              <ion-button fill="outline" [disabled]="busy()" (click)="file.click()">
                @if (loading() === 'photo') {
                  <ion-spinner name="crescent"></ion-spinner>
                } @else {
                  {{ current.user.photo ? 'Ganti foto' : 'Pilih foto' }}
                }
              </ion-button>
              @if (current.user.photo) {
                <ion-button fill="clear" color="danger" [disabled]="busy()" (click)="removePhoto()">
                  @if (loading() === 'remove-photo') {
                    <ion-spinner name="crescent"></ion-spinner>
                  } @else {
                    Hapus foto
                  }
                </ion-button>
              }
              <input #file type="file" accept="image/*" hidden (change)="pickPhoto($event)" />
            </div>
          </section>

          <section>
            <h2 class="section">Email</h2>
            <form (submit)="saveEmail($event)">
              <ion-list [inset]="true">
                <ion-item>
                  <ion-input
                    label="Email baru"
                    labelPlacement="stacked"
                    type="email"
                    autocomplete="email"
                    [placeholder]="current.user.email"
                    [value]="email()"
                    (ionInput)="email.set(value($event))"
                  ></ion-input>
                </ion-item>
                <ion-item>
                  <ion-input
                    #emailPasswordInput
                    label="Password saat ini"
                    labelPlacement="stacked"
                    type="password"
                    autocomplete="current-password"
                    [value]="emailPassword()"
                    (ionInput)="emailPassword.set(value($event))"
                  >
                    <app-password-toggle slot="end" [field]="emailPasswordInput" />
                  </ion-input>
                </ion-item>
              </ion-list>
              <div class="ion-padding-horizontal">
                <ion-button type="submit" expand="block" [disabled]="busy() || !email().trim() || !emailPassword()">
                  @if (loading() === 'email') {
                    <ion-spinner name="crescent"></ion-spinner>
                  } @else {
                    Simpan email
                  }
                </ion-button>
              </div>
            </form>

            <h2 class="section">Password</h2>
            <p class="hint">Setelah diganti, perangkat lain yang memakai akun ini harus masuk lagi.</p>
            <form (submit)="savePassword($event)">
              <ion-list [inset]="true">
                <ion-item>
                  <ion-input
                    #currentPasswordInput
                    label="Password saat ini"
                    labelPlacement="stacked"
                    type="password"
                    autocomplete="current-password"
                    [value]="currentPassword()"
                    (ionInput)="currentPassword.set(value($event))"
                  >
                    <app-password-toggle slot="end" [field]="currentPasswordInput" />
                  </ion-input>
                </ion-item>
                <ion-item>
                  <ion-input
                    #newPasswordInput
                    label="Password baru"
                    labelPlacement="stacked"
                    type="password"
                    autocomplete="new-password"
                    placeholder="minimal 8 karakter"
                    [value]="newPassword()"
                    (ionInput)="newPassword.set(value($event))"
                  >
                    <app-password-toggle slot="end" [field]="newPasswordInput" />
                  </ion-input>
                </ion-item>
                <ion-item>
                  <ion-input
                    #repeatPasswordInput
                    label="Ulangi password baru"
                    labelPlacement="stacked"
                    type="password"
                    autocomplete="new-password"
                    [value]="repeatPassword()"
                    (ionInput)="repeatPassword.set(value($event))"
                  >
                    <app-password-toggle slot="end" [field]="repeatPasswordInput" />
                  </ion-input>
                </ion-item>
              </ion-list>
              <div class="ion-padding-horizontal ion-padding-bottom">
                <ion-button
                  type="submit"
                  expand="block"
                  [disabled]="busy() || !currentPassword() || !newPassword() || !repeatPassword()"
                >
                  @if (loading() === 'password') {
                    <ion-spinner name="crescent"></ion-spinner>
                  } @else {
                    Ganti password
                  }
                </ion-button>
              </div>
            </form>
          </section>
        } @else {
          <p class="hint">Masuk dulu untuk mengatur profil.</p>
          <ion-button routerLink="/pengaturan" routerDirection="back">Ke Pengaturan</ion-button>
        }
      </div>
    </ion-content>
  `,
})
export class ProfilePage {
  private readonly account = inject(AccountService);
  private readonly toasts = inject(ToastController);
  readonly session = inject(SessionStore).session;

  /** Tombol yang sedang memproses, kosong bila tidak ada */
  readonly loading = signal('');
  readonly busy = computed(() => !!this.loading());
  readonly email = signal('');
  readonly emailPassword = signal('');
  readonly currentPassword = signal('');
  readonly newPassword = signal('');
  readonly repeatPassword = signal('');

  value(event: Event): string {
    return String((event as CustomEvent).detail.value ?? '');
  }

  async pickPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    let photo: string;
    try {
      photo = await toAvatar(file);
    } catch {
      await this.notify('Foto tidak bisa dibaca, coba format JPG atau PNG');
      return;
    }
    await this.run('photo', () => this.account.setPhoto(photo), 'Foto disimpan');
  }

  async removePhoto(): Promise<void> {
    await this.run('remove-photo', () => this.account.setPhoto(''), 'Foto dihapus');
  }

  async saveEmail(event: Event): Promise<void> {
    event.preventDefault();
    const email = this.email().trim();
    const password = this.emailPassword();
    if (!email || !password) {
      return;
    }
    if (await this.run('email', () => this.account.setEmail(email, password), 'Email disimpan')) {
      this.email.set('');
      this.emailPassword.set('');
    }
  }

  async savePassword(event: Event): Promise<void> {
    event.preventDefault();
    const current = this.currentPassword();
    const next = this.newPassword();
    if (!current || !next) {
      return;
    }
    if (next.length < 8) {
      await this.notify('Password baru minimal 8 karakter');
      return;
    }
    if (next !== this.repeatPassword()) {
      await this.notify('Ulangan password tidak sama');
      return;
    }
    if (await this.run('password', () => this.account.setPassword(current, next), 'Password diganti')) {
      this.currentPassword.set('');
      this.newPassword.set('');
      this.repeatPassword.set('');
    }
  }

  private async run(button: string, action: () => Promise<void>, success: string): Promise<boolean> {
    if (this.busy()) {
      return false;
    }
    this.loading.set(button);
    try {
      await action();
      await this.notify(success);
      return true;
    } catch (error) {
      await this.notify(errorMessage(error));
      return false;
    } finally {
      this.loading.set('');
    }
  }

  private async notify(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: 2500, position: 'top' });
    await toast.present();
  }
}
