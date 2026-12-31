import { HttpErrorResponse } from '@angular/common/http';
import type { HttpInterceptorFn } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { TimeoutError, catchError, throwError } from 'rxjs';

import { environment } from '../../environments/environment';

export const SESSION_KEY = 'keuangan-keluarga:session';

export type Role = 'suami' | 'istri' | 'anak' | 'lainnya';

export const ROLES: { id: Role; name: string }[] = [
  { id: 'suami', name: 'Suami' },
  { id: 'istri', name: 'Istri' },
  { id: 'anak', name: 'Anak' },
  { id: 'lainnya', name: 'Lainnya' },
];

/** Contoh: "Kepala keluarga · Suami" */
export function memberStatus(member: { id: string; role?: Role | null }, headId: string): string {
  const role = ROLES.find((r) => r.id === member.role)?.name;
  const head = member.id === headId ? 'Kepala keluarga' : '';
  return [head, role].filter(Boolean).join(' · ') || 'Status belum diatur';
}

export interface Subscription {
  /** ISO; batas masa aktif */
  activeUntil: string;
  /** Habis = data keluarga hanya bisa dibaca */
  active: boolean;
  trial: boolean;
  price: number;
}

export interface Profile {
  user: { id: string; name: string; email: string; photo?: string | null };
  family: {
    name: string;
    /** Boleh melihat uang keluarga (ditentukan server) */
    access?: boolean;
    inviteCode: string;
    ownerId: string;
    subscription?: Subscription;
    members: { id: string; name: string; role?: Role | null; photo?: string | null }[];
  } | null;
}

export type Session = Profile & { token: string };

/** Status login. Tanpa session = mode lokal. */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  readonly session = signal<Session | null>(this.load());
  readonly token = computed(() => this.session()?.token ?? null);
  /** Data dibaca dari server hanya bila sudah login DAN punya keluarga */
  readonly cloud = computed(() => !!this.session()?.family);

  set(session: Session | null): void {
    if (session) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
    this.session.set(session);
  }

  private load(): Session | null {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as Session | null;
    } catch {
      return null;
    }
  }
}

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const store = inject(SessionStore);
  const token = store.token();
  if (!token || !request.url.startsWith(environment.apiUrl)) {
    return next(request);
  }
  return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((error: unknown) => {
      // Hanya keluar bila token yang ditolak masih token yang sekarang
      if (error instanceof HttpErrorResponse && error.status === 401 && store.token() === token) {
        store.set(null);
      }
      return throwError(() => error);
    }),
  );
};

/** Permintaan tidak sampai ke server aplikasi: tanpa jaringan, terlalu lama, atau dijawab proxy / portal Wi-Fi */
export function isUnreachable(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse)) {
    return error instanceof TimeoutError;
  }
  // Error dari server aplikasi selalu berisi message
  const fromServer = !!(error.error as { message?: unknown } | null)?.message;
  return error.status < 400 || (error.status >= 500 && !fromServer);
}

export function errorMessage(error: unknown): string {
  if (isUnreachable(error)) {
    return 'Tidak bisa terhubung ke server';
  }
  if (!(error instanceof HttpErrorResponse)) {
    return 'Gagal menyimpan, penyimpanan perangkat penuh/diblokir';
  }
  if (error.status === 429) {
    return 'Terlalu banyak percobaan, tunggu satu menit';
  }
  const message = (error.error as { message?: string | string[] } | null)?.message;
  // 503 dikirim server sendiri dengan penjelasan, mis. email belum diatur
  const explained = (error.status >= 400 && error.status < 500) || error.status === 503;
  if (explained && message) {
    return Array.isArray(message) ? 'Periksa kembali isian Anda' : message;
  }
  return 'Tidak bisa terhubung ke server';
}
