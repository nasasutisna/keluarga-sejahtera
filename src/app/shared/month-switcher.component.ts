import { Component, computed, inject, signal } from '@angular/core';
import { IonButton, IonIcon, IonPopover } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { monthLabel, toDateString } from '../core/format';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

@Component({
  selector: 'app-month-switcher',
  imports: [IonButton, IonIcon, IonPopover],
  template: `
    <div class="month">
      <ion-button fill="clear" aria-label="Bulan sebelumnya" (click)="store.changeMonth(-1)">
        <ion-icon slot="icon-only" name="chevron-back"></ion-icon>
      </ion-button>
      <button
        type="button"
        class="month-trigger"
        aria-haspopup="dialog"
        [attr.aria-expanded]="!!anchor()"
        (click)="open($event)"
      >
        <strong>{{ label() }}</strong>
        <ion-icon name="chevron-down" aria-hidden="true"></ion-icon>
      </button>
      <ion-button fill="clear" aria-label="Bulan berikutnya" (click)="store.changeMonth(1)">
        <ion-icon slot="icon-only" name="chevron-forward"></ion-icon>
      </ion-button>
    </div>

    <ion-popover
      class="month-popover"
      side="bottom"
      alignment="center"
      [arrow]="false"
      [isOpen]="!!anchor()"
      [event]="anchor()"
      (didDismiss)="anchor.set(undefined)"
    >
      <ng-template>
        <div class="month-panel">
          <div class="month-year">
            <ion-button fill="clear" aria-label="Tahun sebelumnya" (click)="year.set(year() - 1)">
              <ion-icon slot="icon-only" name="chevron-back"></ion-icon>
            </ion-button>
            <strong aria-live="polite">{{ year() }}</strong>
            <ion-button fill="clear" aria-label="Tahun berikutnya" (click)="year.set(year() + 1)">
              <ion-icon slot="icon-only" name="chevron-forward"></ion-icon>
            </ion-button>
          </div>
          <div class="month-grid">
            @for (m of months(); track m.value) {
              <button
                type="button"
                [class.selected]="m.value === store.month()"
                [class.current]="m.value === today"
                [attr.aria-label]="m.label"
                [attr.aria-pressed]="m.value === store.month()"
                (click)="pick(m.value)"
              >
                {{ m.short }}
              </button>
            }
          </div>
          <button type="button" class="month-today" (click)="pick(today)">Bulan ini</button>
        </div>
      </ng-template>
    </ion-popover>
  `,
})
export class MonthSwitcherComponent {
  readonly store = inject(FinanceStore);
  readonly label = computed(() => monthLabel(this.store.month()));

  /** Event klik yang membuka panel; undefined berarti tertutup */
  readonly anchor = signal<Event | undefined>(undefined);
  /** Tahun yang sedang ditampilkan di panel */
  readonly year = signal(0);
  today = '';

  readonly months = computed(() =>
    SHORT_MONTHS.map((short, i) => {
      const value = `${this.year()}-${String(i + 1).padStart(2, '0')}`;
      return { short, value, label: monthLabel(value) };
    }),
  );

  open(event: Event): void {
    this.today = toDateString(new Date()).slice(0, 7);
    this.year.set(Number(this.store.month().slice(0, 4)));
    this.anchor.set(event);
  }

  pick(month: string): void {
    this.store.month.set(month);
    this.anchor.set(undefined);
  }
}
