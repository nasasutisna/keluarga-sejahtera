import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AlertController,
  IonButton,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  ModalController,
  ToastController,
  IonRouterLink,
} from '@ionic/angular';

import { AccountService } from '../core/account.service';
import type { Registration } from '../core/account.service';
import { FinanceStore } from '../core/finance.store';
import { ROLES, SessionStore, errorMessage, memberStatus } from '../core/session';
import type { Role } from '../core/session';

import { ForgotPasswordComponent } from './forgot-password.component';
import { MemberFormComponent } from './member-form.component';
import { PasswordToggleComponent } from './password-toggle.component';
import { VerifyEmailComponent } from './verify-email.component';

type Field = 'name' | 'email' | 'password' | 'inviteCode';

@Component({
  selector: 'app-account',
  imports: [
    IonList,
    IonItem,
    IonIcon,
    IonInput,
    IonButton,
    IonLabel,
    IonSegment,
    IonSegmentButton,
    IonSpinner,
    PasswordToggleComponent,
    RouterLink,
    IonRouterLink,
  ],
  template: `
    <h2 class="section">Akun & Keluarga</h2>

    @if (session(); as current) {
      <ion-list [inset]="true">
        <ion-item button routerLink="/pengaturan/profil">
          <span class="avatar" slot="start" aria-hidden="true">
            @if (current.user.photo) {
              <img [src]="current.user.photo" alt="" />
            } @else {
              {{ current.user.name.charAt(0).toUpperCase() }}
            }
          </span>
          <ion-label>
            <h3>Profil saya</h3>
            <p>Foto, email, dan password</p>
          </ion-label>
        </ion-item>
      </ion-list>
    }

    @if (!session()) {
      <p class="hint ion-padding-horizontal">
        Tanpa login, data hanya tersimpan di perangkat ini. Masuk agar bisa dilihat dan diisi bersama keluarga.
      </p>
      <ion-segment [value]="mode()" (ionChange)="mode.set(value($event) === 'register' ? 'register' : 'login')">
        <ion-segment-button value="login"><ion-label>Masuk</ion-label></ion-segment-button>
        <ion-segment-button value="register"><ion-label>Daftar</ion-label></ion-segment-button>
      </ion-segment>
    }

    @if (!session() || !session()!.family) {
      @if (session()) {
        <p class="hint ion-padding-horizontal">
          Halo {{ session()!.user.name }}, Anda belum bergabung dengan keluarga.
        </p>
      }
      <form (submit)="submit($event)">
        @if (needsFamily()) {
          <ion-segment [value]="join() ? 'join' : 'create'" (ionChange)="join.set(value($event) === 'join')">
            <ion-segment-button value="create"><ion-label>Buat keluarga</ion-label></ion-segment-button>
            <ion-segment-button value="join"><ion-label>Punya kode</ion-label></ion-segment-button>
          </ion-segment>
        }
        @if (needsFamily() && join()) {
          <p class="hint ion-padding-horizontal">
            Setelah bergabung, pengelola keluarga akan menetapkan status Anda. Sebelum itu Anda hanya melihat dompet
            sendiri.
          </p>
        }
        @if (needsFamily() && !join()) {
          <p class="hint ion-padding-horizontal">
            Anda akan menjadi pengelola keuangan keluarga di aplikasi ini. Status di bawah hanya untuk label, boleh
            dikosongkan.
          </p>
          <div class="wallets" role="group" aria-label="Status dalam keluarga">
            @for (r of roles; track r.id) {
              <button
                type="button"
                [class.selected]="r.id === role()"
                [attr.aria-pressed]="r.id === role()"
                (click)="role.set(r.id === role() ? undefined : r.id)"
              >
                {{ r.name }}
              </button>
            }
          </div>
        }
        @if (!session() || join()) {
          <ion-list [inset]="true">
            @if (!session() && mode() === 'register') {
              <ion-item>
                <ion-input
                  label="Nama"
                  labelPlacement="stacked"
                  placeholder="mis. Ayah"
                  autocomplete="name"
                  (ionInput)="set('name', $event)"
                ></ion-input>
              </ion-item>
            }
            @if (!session()) {
              <ion-item>
                <ion-input
                  label="Email"
                  labelPlacement="stacked"
                  type="email"
                  placeholder="nama@email.com"
                  autocomplete="email"
                  (ionInput)="set('email', $event)"
                ></ion-input>
              </ion-item>
              <ion-item>
                <ion-input
                  #passwordInput
                  label="Password"
                  labelPlacement="stacked"
                  type="password"
                  [placeholder]="mode() === 'register' ? 'minimal 8 karakter' : '••••••••'"
                  (ionInput)="set('password', $event)"
                >
                  <app-password-toggle slot="end" [field]="passwordInput" />
                </ion-input>
              </ion-item>
            }
            @if (needsFamily() && join()) {
              <ion-item>
                <ion-input
                  label="Kode undangan"
                  labelPlacement="stacked"
                  placeholder="mis. ABCD2345"
                  autocapitalize="characters"
                  (ionInput)="set('inviteCode', $event)"
                ></ion-input>
                <ion-button
                  slot="end"
                  type="button"
                  fill="clear"
                  aria-label="Apa itu kode undangan?"
                  (click)="explainInviteCode()"
                >
                  <ion-icon slot="icon-only" name="information-circle-outline" aria-hidden="true"></ion-icon>
                </ion-button>
              </ion-item>
            }
          </ion-list>
        }
        <div class="ion-padding-horizontal">
          <ion-button type="submit" expand="block" [disabled]="busy()">
            @if (loading() === 'submit') {
              <ion-spinner name="crescent"></ion-spinner>
            } @else {
              {{ session() ? 'Lanjutkan' : mode() === 'register' ? 'Daftar' : 'Masuk' }}
            }
          </ion-button>
          @if (!session() && mode() === 'login') {
            <ion-button fill="clear" expand="block" (click)="forgotPassword()">Lupa password?</ion-button>
          }
        </div>
      </form>
    }

    @if (session()?.family; as family) {
      @if (store.familyAccess() && !store.expired() && store.localCount()) {
        <div class="ion-padding-horizontal ion-padding-bottom">
          <ion-button expand="block" [disabled]="busy()" (click)="offerUpload()">
            @if (loading() === 'upload') {
              <ion-spinner name="crescent"></ion-spinner>
            } @else {
              Unggah {{ store.localCount() }} catatan dari perangkat ini
            }
          </ion-button>
        </div>
      }
      @if (family.inviteCode) {
        <ion-list [inset]="true">
          <ion-item button [detail]="false" (click)="copyCode(family.inviteCode)">
            <ion-label>
              <p>Keluarga {{ familyName() }} · kode undangan</p>
              <h3 class="code">{{ family.inviteCode }}</h3>
            </ion-label>
            <ion-icon slot="end" name="copy-outline" aria-label="Salin"></ion-icon>
          </ion-item>
          @if (isOwner()) {
            <ion-item button [detail]="false" [disabled]="busy()" (click)="run('reset', resetCode)">
              @if (loading() === 'reset') {
                <ion-spinner slot="start" name="crescent"></ion-spinner>
              } @else {
                <ion-icon slot="start" name="refresh-outline" aria-hidden="true"></ion-icon>
              }
              <ion-label>Ganti kode undangan</ion-label>
            </ion-item>
          }
        </ion-list>
      }
      <ion-list [inset]="true">
        @for (member of family.members; track member.id) {
          <ion-item [button]="isOwner()" [detail]="false" (click)="isOwner() && manage(member, family.ownerId)">
            <span class="avatar" slot="start" aria-hidden="true">
              @if (member.photo) {
                <img [src]="member.photo" alt="" />
              } @else {
                {{ member.name.charAt(0).toUpperCase() }}
              }
            </span>
            <ion-label>
              <h3>{{ member.name }}{{ member.id === session()!.user.id ? ' (Anda)' : '' }}</h3>
              <p>{{ status(member, family.ownerId) }}</p>
              @if (isOwner() && member.id !== family.ownerId && member.role !== 'suami' && member.role !== 'istri') {
                <p>Hanya dompet sendiri</p>
              }
            </ion-label>
            @if (isOwner()) {
              <ion-icon slot="end" name="ellipsis-vertical" aria-label="Kelola"></ion-icon>
            }
          </ion-item>
        }
      </ion-list>
    }

    @if (session()) {
      <ion-list [inset]="true">
        <ion-item button [detail]="false" (click)="account.logout()">
          <ion-icon slot="start" name="log-out-outline" color="danger" aria-hidden="true"></ion-icon>
          <ion-label>
            <h3 class="expense">Keluar</h3>
            <p>{{ session()!.user.email }}</p>
          </ion-label>
        </ion-item>
      </ion-list>
    }
  `,
})
export class AccountComponent {
  readonly account = inject(AccountService);
  readonly store = inject(FinanceStore);
  private readonly sessions = inject(SessionStore);
  private readonly alerts = inject(AlertController);
  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);

  readonly session = this.sessions.session;
  readonly mode = this.account.formMode;
  readonly join = signal(false);
  /** Tombol yang sedang memproses, kosong bila tidak ada */
  readonly loading = signal('');
  readonly busy = computed(() => !!this.loading());
  readonly needsFamily = computed(() => !!this.session() || this.mode() === 'register');
  readonly isOwner = computed(() => this.session()?.user.id === this.session()?.family?.ownerId);
  /** Nama pengelola keluarga, ikut berubah bila ia mengganti nama */
  readonly familyName = computed(() => {
    const family = this.session()?.family;
    return family?.members.find((m) => m.id === family.ownerId)?.name ?? family?.name;
  });
  readonly resetCode = (): Promise<void> => this.account.resetInviteCode();

  readonly roles = ROLES;
  readonly status = memberStatus;
  /** Hanya label: pembuat keluarga selalu pengelola, jadi boleh kosong */
  readonly role = signal<Role | undefined>(undefined);

  private fields: Partial<Record<Field, string>> = {};

  value(event: Event): string {
    return String((event as CustomEvent).detail.value ?? '');
  }

  set(field: Field, event: Event): void {
    this.fields[field] = this.value(event);
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    const { name = '', email = '', password = '', inviteCode } = this.fields;
    const role = this.role();
    // Pembuat keluarga = pengelola, jadi namanya dipakai sebagai nama keluarga
    const family = this.join() ? { inviteCode } : { familyName: this.session()?.user.name ?? name, role };
    const loggingIn = !this.session() && this.mode() === 'login';
    const registration = { name, email: email.trim(), password, ...family };
    const registering = !this.session() && !loggingIn;
    let ok = await this.run('submit', () => {
      if (this.session()) {
        return this.account.joinFamily(family);
      }
      return loggingIn ? this.account.login(email, password) : this.account.register(registration);
    });
    if (ok && registering) {
      ok = await this.verifyEmail(registration);
    }
    if (!ok) {
      return;
    }
    this.fields = {};
    if (this.store.cloud() && this.store.familyAccess() && !this.store.expired() && this.store.localCount()) {
      await this.offerUpload();
    }
  }

  async forgotPassword(): Promise<void> {
    const modal = await this.modals.create({
      component: ForgotPasswordComponent,
      componentProps: { email: this.fields.email ?? '' },
      cssClass: 'sheet-modal',
    });
    await modal.present();
    await modal.onDidDismiss();
    if (this.session()) {
      this.fields = {};
      if (this.store.cloud() && this.store.familyAccess() && !this.store.expired() && this.store.localCount()) {
        await this.offerUpload();
      }
    }
  }

  /** true bila kodenya benar dan akun sudah dibuat */
  private async verifyEmail(registration: Registration): Promise<boolean> {
    const modal = await this.modals.create({
      component: VerifyEmailComponent,
      componentProps: { registration },
      cssClass: 'sheet-modal',
    });
    await modal.present();
    await modal.onDidDismiss();
    return !!this.session();
  }

  async offerUpload(): Promise<void> {
    await this.confirm(
      'Unggah data perangkat?',
      `${this.store.localCount()} catatan di perangkat ini akan dipindahkan ke keluarga ${this.familyName()} dan bisa dilihat semua anggota.`,
      'Unggah',
      () => void this.run('upload', () => this.store.uploadLocal(), 'Data berhasil diunggah'),
    );
  }

  async manage(member: { id: string; name: string; role?: Role | null }, ownerId: string): Promise<void> {
    const modal = await this.modals.create({
      component: MemberFormComponent,
      componentProps: { member, ownerId },
      cssClass: 'sheet-modal',
    });
    await modal.present();
  }

  async explainInviteCode(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Apa itu kode undangan?',
      message:
        'Kode 8 huruf/angka untuk bergabung ke keluarga yang sudah dibuat di aplikasi ini. Minta kodenya ke pengelola keluarga; ia bisa melihatnya di menu Pengaturan, bagian Akun & Keluarga.',
      buttons: ['Mengerti'],
    });
    await alert.present();
  }

  async copyCode(code: string): Promise<void> {
    // Clipboard hanya tersedia di HTTPS / localhost
    try {
      await navigator.clipboard.writeText(code);
      await this.notify('Kode disalin');
    } catch {
      await this.notify(`Kode undangan: ${code}`);
    }
  }

  async run(button: string, action: () => Promise<void>, success?: string): Promise<boolean> {
    if (this.busy()) {
      return false;
    }
    this.loading.set(button);
    try {
      await action();
      if (success) {
        await this.notify(success);
      }
      return true;
    } catch (error) {
      await this.notify(errorMessage(error));
      return false;
    } finally {
      this.loading.set('');
    }
  }

  private async confirm(header: string, message: string, ok: string, onOk: () => void): Promise<void> {
    const alert = await this.alerts.create({
      header,
      message,
      buttons: [
        { text: 'Nanti', role: 'cancel' },
        { text: ok, handler: onOk },
      ],
    });
    await alert.present();
  }

  private async notify(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: 2500, position: 'top' });
    await toast.present();
  }
}
