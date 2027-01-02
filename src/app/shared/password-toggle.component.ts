import { Component, input, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';

/** Tombol mata untuk menampilkan / menyembunyikan isi kolom password */
@Component({
  selector: 'app-password-toggle',
  imports: [IonIcon],
  template: `
    <!-- mousedown dicegah agar fokus tetap di kolom: bila tombol ini difokus, scroll assist Ionic
         menggeser ion-input sesaat dan ketukannya meleset -->
    <button
      type="button"
      [attr.aria-label]="shown() ? 'Sembunyikan password' : 'Tampilkan password'"
      (mousedown)="$event.preventDefault()"
      (click)="toggle()"
    >
      <ion-icon [name]="shown() ? 'eye-off-outline' : 'eye-outline'" aria-hidden="true"></ion-icon>
    </button>
  `,
})
export class PasswordToggleComponent {
  /** Kolom yang diatur: <input> biasa atau ion-input */
  readonly field = input.required<{ type: string }>();
  readonly shown = signal(false);

  toggle(): void {
    this.shown.update((shown) => !shown);
    this.field().type = this.shown() ? 'text' : 'password';
  }
}
