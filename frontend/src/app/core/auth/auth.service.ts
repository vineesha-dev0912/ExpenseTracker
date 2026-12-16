import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginRequest, LoginResponse, RegisterRequest, RegisterResponse } from './auth.models';

interface Session {
  token: string;
  expiresAt: number; // epoch milliseconds
  email: string;
}

/** setTimeout cannot wait longer than this (about 24.8 days). */
const MAX_TIMER_MS = 2_147_483_647;

/**
 * Keeps the signed-in session.
 *
 * The JWT lives only in this service's memory: it is never written to localStorage, sessionStorage
 * or a cookie, so a script injected into the page (XSS) cannot read it back from storage.
 * The trade-off is that a page refresh signs the user out.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly session = signal<Session | null>(null);
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;

  /** Email of the signed-in user, or null. */
  readonly email = computed(() => this.session()?.email ?? null);

  /** True while there is a session that has not expired. */
  isAuthenticated(): boolean {
    return this.token() !== null;
  }

  /** The access token, or null when signed out or expired. */
  token(): string | null {
    const s = this.session();
    return s && s.expiresAt > Date.now() ? s.token : null;
  }

  login(request: LoginRequest): Observable<LoginResponse> {
    const email = request.email.trim();
    return this.http
      .post<LoginResponse>(`${environment.apiUrl}/auth/login`, { email, password: request.password })
      .pipe(tap((response) => this.start(response, email)));
  }

  /** Creates the account, then signs in with the same credentials. */
  register(request: RegisterRequest): Observable<LoginResponse> {
    const email = request.email.trim();
    return this.http
      .post<RegisterResponse>(`${environment.apiUrl}/auth/register`, { email, password: request.password })
      .pipe(switchMap(() => this.login({ email, password: request.password })));
  }

  logout(): void {
    this.clear();
    void this.router.navigate(['/login']);
  }

  /** The API rejected our token (expired or invalid): clear it and send the user to sign in again. */
  sessionExpired(): void {
    const returnUrl = this.router.url;
    this.clear();
    void this.router.navigate(['/login'], {
      queryParams: { reason: 'expired', ...(returnUrl && returnUrl !== '/login' ? { returnUrl } : {}) },
    });
  }

  private start(response: LoginResponse, email: string): void {
    this.clearTimer();
    const expiresAt = Date.parse(response.expiresAt);
    this.session.set({ token: response.token, expiresAt, email });

    // Sign out by itself when the token runs out, instead of waiting for a failing request.
    const wait = Math.min(Math.max(expiresAt - Date.now(), 0), MAX_TIMER_MS);
    this.expiryTimer = setTimeout(() => this.sessionExpired(), wait);
  }

  private clear(): void {
    this.clearTimer();
    this.session.set(null);
  }

  private clearTimer(): void {
    if (this.expiryTimer !== undefined) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = undefined;
    }
  }
}
