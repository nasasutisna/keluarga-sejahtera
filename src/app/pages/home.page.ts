import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { AccountService } from '../core/account.service';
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
    IonButton,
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
        } @else {
          <section class="login-prompt" aria-label="Masuk atau daftar">
            <div class="intro">
              <span class="symbol" aria-hidden="true"><ion-icon name="people"></ion-icon></span>
              <div>
                <strong>Catat keuangan bersama keluarga</strong>
                <p>
                  Sekarang catatan hanya tersimpan di perangkat ini. Masuk atau daftar agar bisa dilihat dan diisi
                  bersama.
                </p>
              </div>
            </div>
            <div class="buttons">
              <ion-button size="small" (click)="openAccount('login')">Masuk</ion-button>
              <ion-button size="small" fill="outline" (click)="openAccount('register')">Daftar</ion-button>
            </div>
          </section>
        }
        @if (store.syncError()) {
          <a class="status error" routerLink="/pengaturan">{{ store.syncError() }}</a>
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
                  <ion-icon name="add" aria-hidden="true"></ion-icon>
                  Uang Masuk
                </button>
                <button type="button" class="out" (click)="transactions.open('expense')">
                  <ion-icon name="add" aria-hidden="true"></ion-icon>
                  Uang Keluar
                </button>
              </div>
            }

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

        <app-trend-chart />
      </div>
    </ion-content>
  `,
})
export class HomePage {
  readonly store = inject(FinanceStore);
  readonly transactions = inject(TransactionService);
  readonly sessions = inject(SessionStore);
  readonly rupiah = rupiah;
  private readonly account = inject(AccountService);
  private readonly router = inject(Router);

  /** Contoh: "Pengelola · Suami" atau "Istri" */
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

  openAccount(mode: 'login' | 'register'): void {
    this.account.formMode.set(mode);
    void this.router.navigateByUrl('/pengaturan');
  }
}
