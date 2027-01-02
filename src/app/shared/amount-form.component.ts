import { Component, computed, inject, signal, viewChild } from '@angular/core';
import type { AfterViewInit, ElementRef, OnInit } from '@angular/core';
import { IonButton, IonIcon, IonSpinner, ModalController, ToastController } from '@ionic/angular';

import { formatAmount, parseAmount } from '../core/format';
import { errorMessage } from '../core/session';

/** Isi panel nominal, diteruskan lewat componentProps */
export interface AmountFormProps {
  /** Emoji kategori atau huruf awal nama anggota */
  icon: string;
  heading: string;
  subtitle: string;
  label: string;
  /** Nominal tersimpan, 0 bila belum diatur */
  current: number;
  hint: string;
  removeText: string;
  /** Dipanggil dengan 0 saat dihapus */
  save: (amount: number) => Promise<void>;
}

/** Panel mengatur satu nominal per bulan: batas belanja atau jatah anggota */
@Component({
  selector: 'app-amount-form',
  imports: [IonButton, IonIcon, IonSpinner],
  template: `
    <div class="member-panel amount-panel">
      <header>
        <span class="avatar" aria-hidden="true">{{ icon }}</span>
        <div>
          <h2>{{ heading }}</h2>
          <p>{{ subtitle }}</p>
        </div>
        <button type="button" class="close" aria-label="Tutup" (click)="close()">
          <ion-icon name="close" aria-hidden="true"></ion-icon>
        </button>
      </header>

      <form novalidate (submit)="submit($event)">
        <label class="field">
          <span>{{ label }}</span>
          <div class="amount">
            <strong aria-hidden="true">Rp</strong>
            <input
              #field
              type="text"
              inputmode="numeric"
              autocomplete="off"
              placeholder="0"
              [readOnly]="busy()"
              (input)="onInput()"
            />
          </div>
        </label>
        <p class="caption">{{ hint }}</p>

        <ion-button type="submit" expand="block" [disabled]="busy() || !amount() || amount() === current">
          @if (loading() === 'save') {
            <ion-spinner name="crescent"></ion-spinner>
          } @else {
            Simpan
          }
        </ion-button>
        @if (current) {
          <ion-button fill="clear" color="danger" expand="block" [disabled]="busy()" (click)="store('remove', 0)">
            @if (loading() === 'remove') {
              <ion-spinner name="crescent"></ion-spinner>
            } @else {
              {{ removeText }}
            }
          </ion-button>
        }
      </form>
    </div>
  `,
})
export class AmountFormComponent implements AmountFormProps, OnInit, AfterViewInit {
  // Diisi oleh ModalController lewat componentProps
  icon = '';
  heading = '';
  subtitle = '';
  label = '';
  current = 0;
  hint = '';
  removeText = '';
  save!: AmountFormProps['save'];

  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  readonly amount = signal(0);
  /** Tombol yang sedang memproses, kosong bila tidak ada */
  readonly loading = signal<'' | 'save' | 'remove'>('');
  readonly busy = computed(() => !!this.loading());

  ngOnInit(): void {
    this.amount.set(this.current);
  }

  ngAfterViewInit(): void {
    this.field().nativeElement.value = formatAmount(this.current);
  }

  ionViewDidEnter(): void {
    this.field().nativeElement.focus();
  }

  /** Memberi titik ribuan sambil menjaga kursor di antara angka yang sama */
  onInput(): void {
    const input = this.field().nativeElement;
    const caret = input.selectionStart ?? input.value.length;
    const digitsAfter = input.value.slice(caret).replace(/\D/g, '').length;
    this.amount.set(parseAmount(input.value));
    const text = formatAmount(this.amount());
    input.value = text;
    let position = text.length;
    for (let left = digitsAfter; left > 0 && position > 0; position--) {
      if (text[position - 1] !== '.') {
        left--;
      }
    }
    // Lewati titik agar tombol hapus mengenai angka di depannya
    if (text[position - 1] === '.') {
      position--;
    }
    input.setSelectionRange(position, position);
  }

  close(): Promise<boolean> {
    return this.modals.dismiss();
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.amount() && this.amount() !== this.current) {
      await this.store('save', this.amount());
    }
  }

  async store(button: 'save' | 'remove', amount: number): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.loading.set(button);
    try {
      await this.save(amount);
      await this.close();
      await this.notify(amount ? 'Berhasil disimpan' : 'Berhasil dihapus');
    } catch (error) {
      await this.notify(errorMessage(error), 'danger');
    } finally {
      this.loading.set('');
    }
  }

  private async notify(message: string, color = 'dark'): Promise<void> {
    const toast = await this.toasts.create({ message, color, duration: 2000, position: 'top' });
    await toast.present();
  }
}
