import { Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark' | 'system';

/** Juga dibaca oleh skrip di index.html */
export const THEME_KEY = 'keuangan-keluarga:theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  private readonly current = signal<Theme>(this.load());
  readonly theme = this.current.asReadonly();

  constructor() {
    this.systemDark.addEventListener('change', () => this.apply());
    this.apply();
  }

  set(theme: Theme): void {
    this.current.set(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Penyimpanan diblokir: pilihan hanya berlaku sampai aplikasi ditutup
    }
    this.apply();
  }

  private load(): Theme {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch {
      return 'system';
    }
  }

  private apply(): void {
    const theme = this.current();
    const dark = theme === 'dark' || (theme === 'system' && this.systemDark.matches);
    const root = document.documentElement;
    root.classList.toggle('ion-palette-dark', dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1514' : '#14524a');
  }
}
