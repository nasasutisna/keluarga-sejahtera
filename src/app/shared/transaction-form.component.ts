import { ChangeDetectorRef, Component, computed, inject } from '@angular/core';
import type { OnInit } from '@angular/core';
import {
  ActionSheetController,
  AlertController,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonInput,
  IonItem,
  IonList,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ModalController,
  ToastController,
} from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { formatAmount, parseAmount, toDateString } from '../core/format';
import { ALLOWANCE } from '../core/models';
import type { Category, Transaction, TransactionType } from '../core/models';
import { receiptNote } from '../core/receipt';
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
    IonInput,
    IonTextarea,
    IonFooter,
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
        <input #camera type="file" accept="image/*" capture="environment" hidden (change)="scan($event)" />
        <input #gallery type="file" accept="image/*" hidden (change)="scan($event)" />
        <ion-button
          class="scan"
          expand="block"
          fill="outline"
          [disabled]="scanning"
          (click)="chooseSource(camera, gallery)"
        >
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
        <ion-item>
          <ion-input label="Tanggal" type="date" [value]="date" (ionInput)="date = text($event)"> </ion-input>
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
        <ion-button expand="block" fill="clear" color="danger" (click)="confirmRemove()">
          Hapus catatan ini
        </ion-button>
      }
    </ion-content>

    <ion-footer class="ion-padding">
      <ion-button expand="block" size="large" [disabled]="!valid || busy || scanning" (click)="save()">
        Simpan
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
  private readonly sheets = inject(ActionSheetController);
  private readonly toasts = inject(ToastController);

  categories: Category[] = [];
  categoryId = '';
  amount = 0;
  amountText = '';
  date = toDateString(new Date());
  note = '';

  busy = false;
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

  onAmount(event: Event): void {
    const input = event.target as unknown as IonInput;
    this.amount = parseAmount(this.text(event));
    this.amountText = formatAmount(this.amount);
    // Tulis langsung agar huruf yang ditolak juga hilang dari layar
    input.value = this.amountText;
  }

  async chooseSource(camera: HTMLInputElement, gallery: HTMLInputElement): Promise<void> {
    const sheet = await this.sheets.create({
      header: 'Scan struk',
      buttons: [
        { text: 'Kamera', handler: () => camera.click() },
        { text: 'Galeri', handler: () => gallery.click() },
        { text: 'Batal', role: 'cancel' },
      ],
    });
    await sheet.present();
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
      const { amount, date, items } = receipt;
      if (amount) {
        this.amount = amount;
        this.amountText = formatAmount(amount);
      }
      this.date = date ?? this.date;
      if (!this.note || this.note === this.scannedNote) {
        this.note = this.scannedNote = receiptNote(receipt, this.noteMax);
      }
      this.scanMessage = amount
        ? items.reduce((sum, i) => sum + i.total, 0) === amount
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

  private async persist(action: () => Promise<void>, success: () => string): Promise<boolean> {
    this.busy = true;
    let error = '';
    try {
      await action();
    } catch (e) {
      error = errorMessage(e);
    }
    this.busy = false;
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
