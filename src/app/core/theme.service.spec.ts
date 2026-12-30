import { TestBed } from '@angular/core/testing';

import { THEME_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  const isDark = () => document.documentElement.classList.contains('ion-palette-dark');

  beforeEach(() => localStorage.removeItem(THEME_KEY));

  it('mengikuti perangkat kalau belum memilih', () => {
    expect(TestBed.inject(ThemeService).theme()).toBe('system');
  });

  it('menerapkan dan menyimpan pilihan', () => {
    const service = TestBed.inject(ThemeService);
    service.set('dark');
    expect(isDark()).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    service.set('light');
    expect(isDark()).toBe(false);
  });
});
