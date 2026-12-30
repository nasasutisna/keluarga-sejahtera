import type { Routes } from '@angular/router';

import { TabsPage } from './pages/tabs.page';

export const routes: Routes = [
  {
    path: '',
    component: TabsPage,
    children: [
      { path: 'beranda', loadComponent: () => import('./pages/home.page').then((m) => m.HomePage) },
      {
        path: 'riwayat',
        loadComponent: () => import('./pages/history.page').then((m) => m.HistoryPage),
      },
      {
        path: 'anggaran',
        loadComponent: () => import('./pages/budget.page').then((m) => m.BudgetPage),
      },
      {
        path: 'pengaturan',
        loadComponent: () => import('./pages/settings.page').then((m) => m.SettingsPage),
      },
      {
        path: 'pengaturan/profil',
        loadComponent: () => import('./pages/profile.page').then((m) => m.ProfilePage),
      },
      { path: '', redirectTo: 'beranda', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: 'beranda' },
];
