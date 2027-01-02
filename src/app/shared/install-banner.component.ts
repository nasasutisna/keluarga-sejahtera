import { Component, inject, signal } from '@angular/core';
import { IonButton, IonIcon } from '@ionic/angular';

import { InstallService } from '../core/install.service';
import { SessionStore } from '../core/session';

@Component({
  selector: 'app-install-banner',
  imports: [IonButton, IonIcon],
  template: `
    @if (installer.mode(); as mode) {
      <section class="install" aria-label="Pasang aplikasi">
        <div class="install-bar">
          <img src="assets/icon/icon-192.png" alt="" />
          <div class="text">
            <strong>Pasang aplikasi</strong>
            <small>Buka langsung dari layar utama HP</small>
          </div>
          @if (mode === 'android') {
            <ion-button size="small" (click)="installer.install()">Pasang</ion-button>
          } @else {
            <ion-button size="small" [attr.aria-expanded]="steps()" (click)="steps.set(!steps())">Caranya</ion-button>
          }
          <button type="button" class="dismiss" aria-label="Tutup" (click)="installer.dismiss()">
            <ion-icon name="close" aria-hidden="true"></ion-icon>
          </button>
        </div>
        @if (mode === 'ios' && steps()) {
          <ol>
            <li>
              Ketuk <strong>Bagikan</strong> <ion-icon name="share-outline" aria-hidden="true"></ion-icon> di browser.
              Kalau tidak terlihat, buka menu <strong>•••</strong> dulu.
            </li>
            <li>Pilih <strong>Tambahkan ke Layar Utama</strong> (Add to Home Screen).</li>
            <li>Ketuk <strong>Tambah</strong> (Add).</li>
          </ol>
          <p>Pilihannya tidak ada? Buka halaman ini di Safari.</p>
          @if (sessions.session()) {
            <p>Setelah terpasang, Anda perlu masuk sekali lagi.</p>
          } @else {
            <p class="warn">
              Catatan di browser ini tidak ikut pindah. Masuk atau daftar dulu di Pengaturan dan unggah catatannya, lalu
              masuk lagi di aplikasi.
            </p>
          }
        }
      </section>
    }
  `,
})
export class InstallBannerComponent {
  readonly installer = inject(InstallService);
  readonly sessions = inject(SessionStore);
  readonly steps = signal(false);
}
