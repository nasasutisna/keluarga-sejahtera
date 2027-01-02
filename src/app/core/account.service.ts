import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';

import { SessionStore } from './session';
import type { Profile, Role, Session } from './session';

export interface FamilyChoice {
  familyName?: string;
  inviteCode?: string;
  role?: Role;
}

export type Registration = FamilyChoice & { name: string; email: string; password: string };

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly sessions = inject(SessionStore);
  private readonly api = environment.apiUrl;

  /** Form yang terbuka di Pengaturan; bisa dipilih dari Beranda */
  readonly formMode = signal<'login' | 'register'>('login');

  async login(email: string, password: string): Promise<void> {
    const body = { email, password };
    this.sessions.set(await firstValueFrom(this.http.post<Session>(`${this.api}/auth/login`, body)));
  }

  /** Mengirim kode verifikasi ke email; panggil lagi untuk kirim ulang */
  async register(body: Registration): Promise<void> {
    await firstValueFrom(this.http.post(`${this.api}/auth/register`, body));
  }

  /** Akun dibuat di sini, lalu langsung masuk */
  async verifyEmail(email: string, password: string, code: string): Promise<void> {
    const body = { email, password, code };
    this.sessions.set(await firstValueFrom(this.http.post<Session>(`${this.api}/auth/verify-email`, body)));
  }

  async forgotPassword(email: string): Promise<void> {
    await firstValueFrom(this.http.post(`${this.api}/auth/forgot-password`, { email }));
  }

  /** Berhasil = langsung masuk */
  async resetPassword(email: string, code: string, newPassword: string): Promise<void> {
    const body = { email, code, newPassword };
    this.sessions.set(await firstValueFrom(this.http.post<Session>(`${this.api}/auth/reset-password`, body)));
  }

  logout(): void {
    this.sessions.set(null);
  }

  refresh(): Promise<void> {
    return this.update(this.http.get<Profile>(`${this.api}/me`));
  }

  joinFamily(choice: FamilyChoice): Promise<void> {
    return this.update(this.http.post<Profile>(`${this.api}/family`, choice));
  }

  resetInviteCode(): Promise<void> {
    return this.update(this.http.post<Profile>(`${this.api}/family/invite-code`, {}));
  }

  removeMember(id: string): Promise<void> {
    return this.update(this.http.delete<Profile>(`${this.api}/family/members/${id}`));
  }

  setRole(id: string, role: Role): Promise<void> {
    return this.update(this.http.put<Profile>(`${this.api}/family/members/${id}/role`, { role }));
  }

  rename(id: string, name: string): Promise<void> {
    return this.update(this.http.put<Profile>(`${this.api}/family/members/${id}/name`, { name }));
  }

  setPhoto(photo: string): Promise<void> {
    return this.update(this.http.put<Profile>(`${this.api}/me/photo`, { photo }));
  }

  setEmail(email: string, password: string): Promise<void> {
    return this.update(this.http.put<Profile>(`${this.api}/me/email`, { email, password }));
  }

  /** Server membalas token baru; token lama tidak berlaku lagi */
  async setPassword(currentPassword: string, newPassword: string): Promise<void> {
    const token = this.sessions.token();
    const body = { currentPassword, newPassword };
    const session = await firstValueFrom(this.http.put<Session>(`${this.api}/me/password`, body));
    if (token && this.sessions.token() === token) {
      this.sessions.set(session);
    }
  }

  // Pembayaran Midtrans dinonaktifkan, diganti link donasi (core/donation.ts)
  // Membalas alamat halaman pembayaran Midtrans
  // async checkout(): Promise<string> {
  //   const request = this.http.post<{ redirectUrl: string }>(`${this.api}/billing/checkout`, {});
  //   return (await firstValueFrom(request)).redirectUrl;
  // }

  // Minta server mengecek pembayaran ke Midtrans; true bila tagihan terakhir lunas
  // async syncPayment(): Promise<boolean> {
  //   const request = this.http.post<{ status: string | null }>(`${this.api}/billing/sync`, {});
  //   const { status } = await firstValueFrom(request);
  //   await this.refresh();
  //   return status === 'paid';
  // }

  private async update(request: ReturnType<HttpClient['get']>): Promise<void> {
    const token = this.sessions.token();
    const profile = (await firstValueFrom(request)) as Profile;
    // Abaikan balasan bila sementara itu sudah keluar / ganti akun
    if (token && this.sessions.token() === token) {
      this.sessions.set({ token, ...profile });
    }
  }
}

export const isForbidden = (error: unknown): boolean => error instanceof HttpErrorResponse && error.status === 403;
