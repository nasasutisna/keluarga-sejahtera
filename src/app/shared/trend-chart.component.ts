import { Component, computed, inject, linkedSignal } from '@angular/core';
import { IonCard, IonCardContent } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { monthLabel, rupiah } from '../core/format';

@Component({
  selector: 'app-trend-chart',
  imports: [IonCard, IonCardContent],
  template: `
    <h2 class="section">Pemasukan vs pengeluaran</h2>
    <ion-card class="trend-chart">
      <ion-card-content>
        <div aria-live="polite">
          <p class="month-name">{{ label(active().month) }} · dibanding bulan lalu</p>
          <div class="series">
            @for (s of series(); track s.name) {
              <div>
                <p><span class="key" [class]="s.fill" aria-hidden="true"></span>{{ s.name }}</p>
                <strong>{{ rupiah(s.amount) }}</strong>
                <p class="change">{{ s.change }}</p>
              </div>
            }
          </div>
          <p class="net">{{ net() }}</p>
        </div>
        <div class="bars">
          @for (bar of bars(); track bar.month) {
            <button
              type="button"
              [class.active]="bar.month === active().month"
              [attr.aria-label]="bar.description"
              [attr.aria-pressed]="bar.month === active().month"
              (click)="selected.set(bar.month)"
              (mouseenter)="selected.set(bar.month)"
              (focus)="selected.set(bar.month)"
            >
              <span class="plot">
                <span
                  class="bar income-fill"
                  [style.height.%]="bar.incomeHeight"
                  [style.min-height.px]="bar.income ? 3 : 0"
                ></span>
                <span
                  class="bar expense-fill"
                  [style.height.%]="bar.expenseHeight"
                  [style.min-height.px]="bar.expense ? 3 : 0"
                ></span>
              </span>
              {{ bar.short }}
            </button>
          }
        </div>
      </ion-card-content>
    </ion-card>
  `,
})
export class TrendChartComponent {
  readonly store = inject(FinanceStore);
  readonly rupiah = rupiah;
  readonly label = monthLabel;

  /** Bulan yang disorot; kembali ke bulan yang dilihat saat bulan diganti */
  readonly selected = linkedSignal(() => this.store.month());

  readonly bars = computed(() => {
    const trend = this.store.monthlyTrend();
    // Satu skala untuk keduanya agar bisa dibandingkan
    const max = Math.max(1, ...trend.flatMap((m) => [m.income, m.expense]));
    return trend.map((m) => ({
      ...m,
      incomeHeight: (m.income / max) * 100,
      expenseHeight: (m.expense / max) * 100,
      short: monthLabel(m.month).slice(0, 3),
      description: `${monthLabel(m.month)}: pemasukan ${rupiah(m.income)}, pengeluaran ${rupiah(m.expense)}`,
    }));
  });

  readonly active = computed(() => this.bars().find((b) => b.month === this.selected()) ?? this.bars()[5]);

  readonly series = computed(() => {
    const m = this.active();
    return [
      { name: 'Pemasukan', fill: 'key income-fill', amount: m.income, change: this.changeText(m.incomeChange) },
      { name: 'Pengeluaran', fill: 'key expense-fill', amount: m.expense, change: this.changeText(m.expenseChange) },
    ];
  });

  readonly net = computed(() => {
    const { income, expense } = this.active();
    if (income === expense) {
      return 'Pemasukan dan pengeluaran seimbang';
    }
    return income > expense
      ? `Sisa bulan ini ${rupiah(income - expense)}`
      : `Pengeluaran lebih besar ${rupiah(expense - income)}`;
  });

  private changeText(change: number): string {
    if (!change) {
      return 'Tetap';
    }
    return `${change > 0 ? '▲ Naik' : '▼ Turun'} ${rupiah(Math.abs(change))}`;
  }
}
