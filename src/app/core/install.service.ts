import { Injectable, computed, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';

/** Belum ada di tipe bawaan TypeScript */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const INSTALL_DISMISSED_KEY = 'keuangan-keluarga:install-ditutup';
/** Setelah ditutup, banner baru muncul lagi sesudah 14 hari */
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class InstallService {
  private readonly promptEvent = signal<InstallPromptEvent | null>(null);
  private readonly hidden = signal(isInstalled() || isSnoozed());

  /** android: bisa langsung dipasang. ios: hanya bisa lewat menu Bagikan. */
  readonly mode = computed<'android' | 'ios' | null>(() => {
    if (this.hidden()) {
      return null;
    }
    if (this.promptEvent()) {
      return 'android';
    }
    return isIos() ? 'ios' : null;
  });

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      // Desktop tetap memakai tombol pasang bawaan browser
      if (!/Android/i.test(navigator.userAgent)) {
        return;
      }
      event.preventDefault();
      this.promptEvent.set(event as InstallPromptEvent);
    });
    window.addEventListener('appinstalled', () => this.hidden.set(true));
  }

  async install(): Promise<void> {
    const event = this.promptEvent();
    if (!event) {
      return;
    }
    // Browser hanya mengizinkan satu kali pakai per event
    this.promptEvent.set(null);
    await event.prompt();
    if ((await event.userChoice).outcome === 'dismissed') {
      this.dismiss();
    }
  }

  dismiss(): void {
    this.hidden.set(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Penyimpanan diblokir: banner hanya tertutup sampai halaman dimuat ulang
    }
  }
}

function isInstalled(): boolean {
  return (
    Capacitor.isNativePlatform() ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isSnoozed(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(INSTALL_DISMISSED_KEY)) < SNOOZE_MS;
  } catch {
    return false;
  }
}

function isIos(): boolean {
  // iPad modern mengaku sebagai Mac, bedanya punya layar sentuh
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}
