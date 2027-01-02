import { Component, computed, inject } from '@angular/core';
import {
  ModalController,
  IonButton,
  IonIcon,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonProgressBar,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { monthLabel, rupiah } from '../core/format';
import { ALLOWANCE } from '../core/models';
import type { Category } from '../core/models';
import { AllowancesComponent } from '../shared/allowances.component';
import { AmountFormComponent } from '../shared/amount-form.component';
import type { AmountFormProps } from '../shared/amount-form.component';
import { CategoryFormComponent } from '../shared/category-form.component';
import { MonthSwitcherComponent } from '../shared/month-switcher.component';

@Component({
  selector: 'app-budget',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonProgressBar,
    IonButton,
    IonIcon,
    MonthSwitcherComponent,
    AllowancesComponent,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>Anggaran Bulanan</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="page budget">
        <app-month-switcher />
        <app-allowances />

        @if (store.familyAccess()) {
          <div class="section-bar">
            <h2 class="section">Batas Belanja Keluarga</h2>
            @if (store.canAddCategory()) {
              <ion-button size="small" fill="outline" (click)="addCategory()">
                <ion-icon slot="start" name="add" aria-hidden="true"></ion-icon>
                Kategori baru
              </ion-button>
            }
          </div>
          <p class="hint ion-padding-horizontal">
            @if (store.expired()) {
              Langganan habis, batas belanja hanya bisa dilihat.
            } @else {
              Ketuk kategori untuk mengatur batas belanja. Batas berlaku untuk setiap bulan.
            }
            @if (!store.cloud()) {
              Masuk dengan akun keluarga untuk menambah kategori sendiri.
            }
          </p>

          <ion-list [inset]="true">
            @for (row of rows(); track row.category.id) {
              <ion-item [button]="!store.expired()" [detail]="false" (click)="edit(row.category)">
                <span class="emoji" slot="start">{{ row.category.icon }}</span>
                <ion-label>
                  <h3>{{ row.category.name }}</h3>
                  @if (row.limit) {
                    <p>Terpakai {{ rupiah(row.spent) }} dari {{ rupiah(row.limit) }}</p>
                    <ion-progress-bar [value]="row.spent / row.limit" [color]="row.color"> </ion-progress-bar>
                    <p [class.expense]="row.spent > row.limit">
                      {{ row.spent > row.limit ? 'Lewat' : 'Sisa' }}
                      {{ rupiah(abs(row.limit - row.spent)) }}
                    </p>
                  } @else {
                    <p>Terpakai {{ rupiah(row.spent) }} · belum ada batas</p>
                  }
                </ion-label>
              </ion-item>
            }
          </ion-list>
        }
      </div>
    </ion-content>
  `,
})
export class BudgetPage {
  readonly store = inject(FinanceStore);
  private readonly modals = inject(ModalController);
  readonly rupiah = rupiah;
  readonly abs = Math.abs;

  readonly rows = computed(() =>
    this.store
      .categories()
      .filter((c) => c.type === 'expense' && c.wallets.includes('family') && c.id !== ALLOWANCE)
      .map((category) => {
        const spent = this.store.familySpent()[category.id] ?? 0;
        const limit = this.store.budgets()[category.id] ?? 0;
        const ratio = limit ? spent / limit : 0;
        const color = ratio > 1 ? 'danger' : ratio >= 0.8 ? 'warning' : 'success';
        return { category, spent, limit, color };
      }),
  );

  async addCategory(): Promise<void> {
    const modal = await this.modals.create({ component: CategoryFormComponent });
    await modal.present();
  }

  async edit(category: Category): Promise<void> {
    if (this.store.expired()) {
      return;
    }
    const spent = this.store.familySpent()[category.id] ?? 0;
    const componentProps: AmountFormProps = {
      icon: category.icon,
      heading: category.name,
      subtitle: `Terpakai ${rupiah(spent)} di ${monthLabel(this.store.month())}`,
      label: 'Batas belanja per bulan',
      current: this.store.budgets()[category.id] ?? 0,
      hint: 'Batas yang sama berlaku untuk setiap bulan.',
      removeText: 'Hapus batas',
      save: (amount) => this.store.setBudget(category.id, amount),
    };
    const modal = await this.modals.create({
      component: AmountFormComponent,
      componentProps,
      cssClass: 'sheet-modal',
    });
    await modal.present();
  }
}
