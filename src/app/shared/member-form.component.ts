import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { IonButton, IonIcon, IonSpinner, ModalController, ToastController } from '@ionic/angular';

import { AccountService } from '../core/account.service';
import { FinanceStore } from '../core/finance.store';
import { ROLES, errorMessage, memberStatus } from '../core/session';
import type { Profile, Role } from '../core/session';

type Member = NonNullable<Profile['family']>['members'][number];

/** Panel kelola anggota: nama, status, dan keluarkan */
@Component({
  selector: 'app-member-form',
  imports: [IonButton, IonIcon, IonSpinner],
  template: `
    <div class="member-panel">
      <header>
        <span class="avatar" aria-hidden="true">
          @if (member.photo) {
            <img [src]="member.photo" alt="" />
          } @else {
            {{ member.name.charAt(0).toUpperCase() }}
          }
        </span>
        <div>
          <h2>{{ member.name }}</h2>
          <p>{{ status }}</p>
        </div>
        <button type="button" class="close" aria-label="Tutup" (click)="close()">
          <ion-icon name="close" aria-hidden="true"></ion-icon>
        </button>
      </header>

      <form (submit)="save($event)">
        <label class="field">
          <span>Nama</span>
          <input type="text" maxlength="60" autocomplete="off" [value]="name()" (input)="setName($event)" />
        </label>

        <p class="caption">Status dalam keluarga</p>
        <div class="roles" role="group" aria-label="Status dalam keluarga">
          @for (r of roles; track r.id) {
            <button
              type="button"
              [class.selected]="r.id === role()"
              [attr.aria-pressed]="r.id === role()"
              (click)="role.set(r.id)"
            >
              <strong>{{ r.name }}</strong>
              @if (!isHead) {
                <small>{{ r.id === 'suami' || r.id === 'istri' ? 'Lihat uang keluarga' : 'Dompet sendiri' }}</small>
              }
            </button>
          }
        </div>

        @if (!confirming()) {
          <ion-button type="submit" expand="block" [disabled]="busy() || !changed()">
            @if (busy()) {
              <ion-spinner name="crescent"></ion-spinner>
            } @else {
              Simpan perubahan
            }
          </ion-button>
          @if (!isHead) {
            <ion-button fill="clear" color="danger" expand="block" [disabled]="busy()" (click)="confirming.set(true)">
              Keluarkan dari keluarga
            </ion-button>
          }
        } @else {
          <div class="danger-box" role="alert">
            <strong>Keluarkan {{ member.name }}?</strong>
            <p>Ia tidak bisa lagi melihat data keluarga. Kode undangan akan diganti.</p>
            <div>
              <ion-button fill="outline" color="medium" [disabled]="busy()" (click)="confirming.set(false)">
                Batal
              </ion-button>
              <ion-button color="danger" [disabled]="busy()" (click)="remove()">
                @if (busy()) {
                  <ion-spinner name="crescent"></ion-spinner>
                } @else {
                  Keluarkan
                }
              </ion-button>
            </div>
          </div>
        }
      </form>
    </div>
  `,
})
export class MemberFormComponent implements OnInit {
  // Diisi oleh ModalController lewat componentProps
  member!: Member;
  ownerId!: string;

  private readonly account = inject(AccountService);
  private readonly store = inject(FinanceStore);
  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);

  readonly roles = ROLES;
  readonly name = signal('');
  readonly role = signal<Role | null>(null);
  readonly busy = signal(false);
  readonly confirming = signal(false);

  isHead = false;
  status = '';

  ngOnInit(): void {
    this.isHead = this.member.id === this.ownerId;
    this.status = memberStatus(this.member, this.ownerId);
    this.name.set(this.member.name);
    this.role.set(this.member.role ?? null);
  }

  setName(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  changed(): boolean {
    return this.name().trim() !== this.member.name || this.role() !== (this.member.role ?? null);
  }

  close(): Promise<boolean> {
    return this.modals.dismiss();
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.name().trim();
    const role = this.role();
    if (!this.changed()) {
      return;
    }
    if (name.length < 2) {
      await this.notify('Nama minimal 2 huruf');
      return;
    }
    await this.run(async () => {
      if (name !== this.member.name) {
        await this.account.rename(this.member.id, name);
        // Nama penerima pada catatan jatah ikut diperbarui
        await this.store.refresh();
      }
      if (role && role !== this.member.role) {
        await this.account.setRole(this.member.id, role);
      }
    }, 'Perubahan disimpan');
  }

  async remove(): Promise<void> {
    await this.run(() => this.account.removeMember(this.member.id), `${this.member.name} dikeluarkan`);
  }

  private async run(action: () => Promise<void>, success: string): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      await action();
      await this.close();
      await this.notify(success);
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
