import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonCard, IonCardContent, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar } from '@ionic/angular';

import { FinanceStore } from '../core/finance.store';
import { rupiah } from '../core/format';
import { SessionStore, memberStatus } from '../core/session';
import { InstallBannerComponent } from '../shared/install-banner.component';
import { MonthSwitcherComponent } from '../shared/month-switcher.component';
import { TransactionListComponent } from '../shared/transaction-list.component';
import { TransactionService } from '../shared/transaction.service';
import { TrendChartComponent } from '../shared/trend-chart.component';
import { WalletSwitcherComponent } from '../shared/wallet-switcher.component';

@Component({
  selector: 'app-home',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardContent,
    IonIcon,
    RouterLink,
    InstallBannerComponent,
    TrendChartComponent,
    WalletSwitcherComponent,
    MonthSwitcherComponent,
    TransactionListComponent,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-title>
          <span class="title-brand">
            <img src="assets/brand/logo.svg" alt="" />
            Keluarga Sejahtera
          </span>
        </ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="page">
        <app-install-banner />
        @if (sessions.session(); as session) {
          <a class="greeting" routerLink="/pengaturan/profil">
            <span class="avatar" aria-hidden="true">
              @if (session.user.photo) {
                <img [src]="session.user.photo" alt="" />
              } @else {
                {{ session.user.name.charAt(0).toUpperCase() }}
              }
            </span>
            <span class="who">
              <strong>Halo, {{ session.user.name }}</strong>
              <small>{{ statusLine() }}</small>
            </span>
            <ion-icon name="chevron-forward" aria-hidden="true"></ion-icon>
          </a>
        }
        @if (store.syncError()) {
          <a class="status error" routerLink="/pengaturan">{{ store.syncError() }}</a>
        } @else if (!sessions.session()) {
          <a class="status" routerLink="/pengaturan">
            Tersimpan di perangkat ini · masuk untuk berbagi dengan keluarga
          </a>
        }
        @if (store.pendingCount(); as count) {
          <a class="status" routerLink="/riwayat">{{ count }} catatan tersimpan di perangkat, belum terkirim</a>
        }
        @if (store.expired()) {
          <a class="status error" routerLink="/pengaturan">Langganan habis · data hanya bisa dilihat. Perpanjang</a>
        }
        <div class="filters">
          <app-wallet-switcher />
          <app-month-switcher />
        </div>

        <div class="dashboard">
          <div>
            <section class="hero">
              <p>{{ heroLabel() }}</p>
              <h1 [class.minus]="store.balance() < 0">{{ rupiah(store.balance()) }}</h1>
              <div class="totals">
                <div>
                  <p>Masuk bulan ini</p>
                  <strong>{{ rupiah(store.income()) }}</strong>
                </div>
                <div>
                  <p>Keluar bulan ini</p>
                  <strong>{{ rupiah(store.expense()) }}</strong>
                </div>
              </div>
            </section>

            @if (store.canWrite()) {
              <div class="actions">
                <button type="button" class="in" (click)="transactions.open('income')">
                  <ion-icon name="arrow-down" aria-hidden="true"></ion-icon>
                  Uang Masuk
                </button>
                <button type="button" class="out" (click)="transactions.open('expense')">
                  <ion-icon name="arrow-up" aria-hidden="true"></ion-icon>
                  Uang Keluar
                </button>
              </div>
            } @else if (!store.expired()) {
              <p class="hint ion-padding-horizontal ion-text-center">Dompet anggota lain hanya bisa dilihat.</p>
            }

            @if (store.wallet()) {
              <p class="hint ion-padding-horizontal ion-text-center">
                Dompet pribadi: hanya pemilik dan kepala keluarga yang bisa melihat.
              </p>
            }

            <app-trend-chart />

            @if (top().length) {
              <h2 class="section">Paling banyak dipakai</h2>
              <ion-card>
                <ion-card-content>
                  @for (row of top(); track row.id) {
                    <div class="row">
                      <span>{{ row.icon }} {{ row.name }}</span>
                      <strong>{{ rupiah(row.amount) }}</strong>
                    </div>
                  }
                </ion-card-content>
              </ion-card>
            }
          </div>
          <div class="recent">
            <h2 class="section">Catatan terbaru</h2>
            @if (recent().length) {
              <app-transaction-list [items]="recent()" />
            } @else {
              <p class="empty">Belum ada catatan di bulan ini.</p>
            }
          </div>
        </div>
      </div>
    </ion-content>
  `,
})
export class HomePage {
  readonly store = inject(FinanceStore);
  readonly transactions = inject(TransactionService);
  readonly sessions = inject(SessionStore);
  readonly rupiah = rupiah;

  /** Contoh: "Kepala keluarga · Suami" atau "Istri" */
  readonly statusLine = computed(() => {
    const session = this.sessions.session();
    const family = session?.family;
    if (!family) {
      return 'Belum bergabung dengan keluarga';
    }
    const me = family.members.find((m) => m.id === session.user.id);
    return memberStatus(me ?? session.user, family.ownerId);
  });

  readonly heroLabel = computed(() => {
    const id = this.store.wallet();
    if (!id) {
      return this.store.cloud() ? 'Sisa uang keluarga' : 'Sisa uang';
    }
    const name = this.store.wallets().find((w) => w.id === id)?.name;
    return name === 'Saya' ? 'Sisa uang saya' : `Sisa uang ${name}`;
  });

  readonly recent = computed(() => this.store.monthTransactions().slice(0, 5));

  readonly top = computed(() =>
    Object.entries(this.store.spentByCategory())
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)
      .map(([id, amount]) => ({ ...this.store.findCategory(id)!, amount })),
  );
}
