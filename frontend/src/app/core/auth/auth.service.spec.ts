import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let router: Router;

  const inOneHour = () => new Date(Date.now() + 3_600_000).toISOString();

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function signIn(email = 'a@b.com', token = 'jwt-1') {
    auth.login({ email, password: 'secret123' }).subscribe();
    http.expectOne('/api/auth/login').flush({ token, expiresAt: inOneHour() });
  }

  it('starts signed out', () => {
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.token()).toBeNull();
    expect(auth.email()).toBeNull();
  });

  it('login posts the trimmed email and keeps the token', () => {
    auth.login({ email: '  a@b.com ', password: 'secret123' }).subscribe();

    const request = http.expectOne('/api/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'a@b.com', password: 'secret123' });
    request.flush({ token: 'jwt-1', expiresAt: inOneHour() });

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.token()).toBe('jwt-1');
    expect(auth.email()).toBe('a@b.com');
  });

  it('never writes the token to localStorage, sessionStorage or cookies', () => {
    signIn();

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
  });

  it('a failed login leaves the user signed out', () => {
    let status = 0;
    auth.login({ email: 'a@b.com', password: 'wrong' }).subscribe({ error: (e) => (status = e.status) });
    http.expectOne('/api/auth/login').flush('Invalid email or password.', { status: 401, statusText: 'Unauthorized' });

    expect(status).toBe(401);
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('register creates the account and then signs in', () => {
    let done = false;
    auth.register({ email: 'new@b.com', password: 'secret123' }).subscribe(() => (done = true));

    http.expectOne('/api/auth/register').flush({ userId: 'u1', email: 'new@b.com' });
    expect(auth.isAuthenticated()).toBe(false); // not yet: the login call is still pending
    http.expectOne('/api/auth/login').flush({ token: 'jwt-2', expiresAt: inOneHour() });

    expect(done).toBe(true);
    expect(auth.token()).toBe('jwt-2');
    expect(auth.email()).toBe('new@b.com');
  });

  it('register does not sign in when the account already exists', () => {
    let status = 0;
    auth.register({ email: 'a@b.com', password: 'secret123' }).subscribe({ error: (e) => (status = e.status) });
    http.expectOne('/api/auth/register').flush('An account with this email already exists.', { status: 409, statusText: 'Conflict' });

    expect(status).toBe(409);
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('logout clears the session and goes to the login page', () => {
    signIn();
    auth.logout();

    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.email()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('stops using a token once it has expired', () => {
    signIn();
    expect(auth.token()).toBe('jwt-1');

    vi.advanceTimersByTime(3_600_001);

    expect(auth.token()).toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('signs out by itself when the token expires', () => {
    signIn();
    vi.advanceTimersByTime(3_600_001);

    expect(router.navigate).toHaveBeenCalledWith(['/login'], expect.objectContaining({ queryParams: expect.objectContaining({ reason: 'expired' }) }));
  });

  it('a second login replaces the first session and its timer', () => {
    signIn('a@b.com', 'jwt-1');
    signIn('c@d.com', 'jwt-2');

    expect(auth.token()).toBe('jwt-2');
    expect(auth.email()).toBe('c@d.com');
  });

  it('sessionExpired clears the session and remembers where the user was', () => {
    signIn();
    vi.spyOn(router, 'url', 'get').mockReturnValue('/dashboard');

    auth.sessionExpired();

    expect(auth.isAuthenticated()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'expired', returnUrl: '/dashboard' } });
  });
});
