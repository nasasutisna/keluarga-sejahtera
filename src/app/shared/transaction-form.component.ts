import { ChangeDetectorRef, Component, computed, inject } from '@angular/core';
import type { OnInit } from '@angular/core';
import {
  AlertController,
  IonButton,
  IonButtons,
  IonContent,
  IonDatetime,
  IonFooter,
  IonHeader,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ModalController,
  ToastController,
} from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { dateLabel, formatAmount, parseAmount, toDateString } from '../core/format';
import { ALLOWANCE } from '../core/models';
import type { Category, Transaction, TransactionType } from '../core/models';
import { isComplete, receiptNote } from '../core/receipt';
import { ReceiptReader } from '../core/receipt-reader';
import { SessionStore, errorMessage } from '../core/session';

@Component({
  selector: 'app-transaction-form',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonModal,
    IonDatetime,
    IonInput,
    IonTextarea,
    IonFooter,
    IonSpinner,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>
          {{ existing ? 'Ubah' : 'Catat' }} {{ type === 'income' ? 'Uang Masuk' : 'Uang Keluar' }}
        </ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="close()">Batal</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      @if (existing && store.pending(existing.id)?.error; as reason) {
        <p class="hint" role="alert">Belum terkirim: {{ reason }}. Perbaiki lalu simpan lagi.</p>
      }
      @if (type === 'expense' && !existing) {
        <input #receiptFile type="file" accept="image/*" hidden (change)="scan($event)" />
        <ion-button class="scan" expand="block" fill="outline" [disabled]="scanning" (click)="receiptFile.click()">
          {{ scanning ? 'Membaca struk…' : 'Scan struk' }}
        </ion-button>
        @if (scanMessage) {
          <p class="hint" role="status">{{ scanMessage }}</p>
        }
      }

      <div class="amount-box" [class]="type">
        <ion-input
          class="amount"
          label="Jumlah (Rp)"
          labelPlacement="stacked"
          inputmode="numeric"
          placeholder="0"
          [value]="amountText"
          (ionInput)="onAmount($event)"
        ></ion-input>
      </div>

      @if (store.cloud()) {
        <p class="hint">
          Dicatat di <strong>{{ wallet ? 'dompet pribadi Anda' : 'uang keluarga' }}</strong>
        </p>
      }

      <p class="hint">Pilih kategori</p>
      <div class="categories">
        @for (c of categories; track c.id) {
          <button
            type="button"
            [class.selected]="c.id === categoryId"
            [attr.aria-pressed]="c.id === categoryId"
            (click)="categoryId = c.id"
          >
            <span>{{ c.icon }}</span>
            {{ c.name }}
          </button>
        }
      </div>

      @if (categoryId === allowance && store.cloud()) {
        <p class="hint">Jatah untuk siapa?</p>
        <div class="wallets">
          @for (m of members(); track m.id) {
            <button
              type="button"
              [class.selected]="m.id === recipientId"
              [attr.aria-pressed]="m.id === recipientId"
              (click)="recipientId = m.id"
            >
              {{ m.name }}
            </button>
          }
        </div>
      }

      <ion-list>
        <ion-item button [detail]="false" (click)="pickingDate = true">
          <ion-label>Tanggal</ion-label>
          <ion-label slot="end" class="picked-date">{{ dateLabel(date) }}</ion-label>
        </ion-item>
        <ion-item>
          <ion-textarea
            label="Catatan"
            labelPlacement="stacked"
            placeholder="boleh dikosongkan"
            [autoGrow]="true"
            [rows]="1"
            [maxlength]="noteMax"
            [value]="note"
            (ionInput)="note = text($event)"
          ></ion-textarea>
        </ion-item>
      </ion-list>

      @if (existing) {
        <ion-button expand="block" fill="clear" color="danger" [disabled]="!!busy" (click)="confirmRemove()">
          @if (busy === 'remove') {
            <ion-spinner name="crescent"></ion-spinner>
          } @else {
            Hapus catatan ini
          }
        </ion-button>
      }
    </ion-content>

    <ion-modal class="date-modal" aria-label="Pilih tanggal" [isOpen]="pickingDate" (didDismiss)="pickingDate = false">
      <ng-template>
        <ion-datetime
          presentation="date"
          locale="id-ID"
          size="cover"
          [firstDayOfWeek]="1"
          [max]="maxDate"
          [value]="date"
          [showDefaultButtons]="true"
          cancelText="Batal"
          doneText="Pilih"
          (ionChange)="pickDate($event)"
        ></ion-datetime>
      </ng-template>
    </ion-modal>

    <ion-footer class="ion-padding">
      <ion-button expand="block" size="large" [disabled]="!valid || !!busy || scanning" (click)="save()">
        @if (busy === 'save') {
          <ion-spinner name="crescent"></ion-spinner>
        } @else {
          Simpan
        }
      </ion-button>
    </ion-footer>
  `,
})
export class TransactionFormComponent implements OnInit {
  // Diisi oleh ModalController lewat componentProps
  type: TransactionType = 'expense';
  existing?: Transaction;
  wallet = '';

  private readonly changes = inject(ChangeDetectorRef);
  readonly store = inject(FinanceStore);
  private readonly sessions = inject(SessionStore);
  readonly allowance = ALLOWANCE;
  readonly members = computed(() => this.sessions.session()?.family?.members ?? []);
  recipientId = '';
  private readonly modals = inject(ModalController);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);

  categories: Category[] = [];
  categoryId = '';
  amount = 0;
  amountText = '';
  date = toDateString(new Date());
  pickingDate = false;
  readonly dateLabel = dateLabel;
  // Bawaan ion-datetime berhenti di akhir tahun ini
  readonly maxDate = `${new Date().getFullYear() + 10}-12-31`;
  note = '';

  /** Tombol yang sedang memproses, kosong bila tidak ada */
  busy: '' | 'save' | 'remove' = '';
  scanning = false;
  scanMessage = '';
  readonly noteMax = 1000;
  // Catatan hasil scan boleh ditimpa scan berikutnya, ketikan sendiri tidak
  private scannedNote = '';
  private readonly receipts = inject(ReceiptReader);
  // Dibuat sekali agar percobaan ulang tidak menghasilkan catatan ganda
  private readonly newId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  get valid(): boolean {
    const needsRecipient = this.categoryId === ALLOWANCE && this.store.cloud();
    return this.amount > 0 && !!this.categoryId && !!this.date && (!needsRecipient || !!this.recipientId);
  }

  ngOnInit(): void {
    const kind = this.wallet ? 'personal' : 'family';
    this.categories = this.store
      .categories()
      .filter((c) => c.type === this.type && c.wallets.includes(kind) && (c.id !== ALLOWANCE || this.store.isHead()));
    if (this.existing) {
      const { categoryId, amount, date, note } = this.existing;
      this.recipientId = this.existing.recipientId ?? '';
      Object.assign(this, { categoryId, amount, date, note, amountText: formatAmount(amount) });
    }
  }

  text(event: Event): string {
    return String((event as CustomEvent).detail.value ?? '');
  }

  pickDate(event: Event): void {
    // Nilainya bisa memuat jam, yang disimpan hanya YYYY-MM-DD
    this.date = this.text(event).slice(0, 10) || this.date;
  }

  onAmount(event: Event): void {
    const input = event.target as unknown as IonInput;
    this.amount = parseAmount(this.text(event));
    this.amountText = formatAmount(this.amount);
    // Tulis langsung agar huruf yang ditolak juga hilang dari layar
    input.value = this.amountText;
  }

  async scan(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Dikosongkan agar foto yang sama bisa dipilih lagi
    input.value = '';
    if (!file || this.scanning) {
      return;
    }
    this.scanning = true;
    this.scanMessage = '';
    try {
      const receipt = await this.receipts.read(file);
      const { amount, date } = receipt;
      if (amount) {
        this.amount = amount;
        this.amountText = formatAmount(amount);
      }
      this.date = date ?? this.date;
      if (!this.note || this.note === this.scannedNote) {
        this.note = this.scannedNote = receiptNote(receipt, this.noteMax);
      }
      this.scanMessage = amount
        ? isComplete(receipt)
          ? 'Periksa lagi jumlah dan tanggalnya sebelum disimpan.'
          : 'Rincian barang mungkin belum lengkap. Periksa jumlah dan catatannya.'
        : 'Total tidak terbaca. Isi jumlahnya sendiri.';
    } catch {
      this.scanMessage = 'Struk gagal dibaca. Coba foto lain atau isi sendiri.';
    }
    this.scanning = false;
    this.changes.markForCheck();
  }

  async save(): Promise<void> {
    if (!this.valid || this.busy) {
      return;
    }
    const id = this.existing?.id ?? this.newId;
    const saved = await this.persist(
      'save',
      () =>
        this.store.save({
          id,
          type: this.type,
          amount: this.amount,
          categoryId: this.categoryId,
          date: this.date,
          note: this.note.trim(),
          ownerId: this.wallet,
          recipientId: this.categoryId === ALLOWANCE ? this.recipientId || null : null,
        }),
      () =>
        this.store.pending(id) ? 'Tersimpan di perangkat, dikirim otomatis saat ada koneksi' : 'Berhasil disimpan',
    );
    if (saved) {
      await this.close();
    }
  }

  async confirmRemove(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Hapus catatan?',
      message: 'Catatan yang dihapus tidak bisa dikembalikan.',
      buttons: [
        { text: 'Batal', role: 'cancel' },
        {
          text: 'Hapus',
          role: 'destructive',
          handler: () => {
            void this.persist(
              'remove',
              () => this.store.remove(this.existing!.id),
              () => 'Catatan dihapus',
            ).then((ok) => ok && this.close());
          },
        },
      ],
    });
    await alert.present();
  }

  close(): Promise<boolean> {
    return this.modals.dismiss();
  }

  private async persist(
    button: 'save' | 'remove',
    action: () => Promise<void>,
    success: () => string,
  ): Promise<boolean> {
    this.busy = button;
    this.changes.markForCheck();
    let error = '';
    try {
      await action();
    } catch (e) {
      error = errorMessage(e);
    }
    this.busy = '';
    this.changes.markForCheck();
    const ok = !error;
    const toast = await this.toasts.create({
      message: ok ? success() : error,
      color: ok ? 'dark' : 'danger',
      duration: 1800,
      position: 'top',
    });
    await toast.present();
    return ok;
  }
}
