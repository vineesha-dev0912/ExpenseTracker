import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { authGuard, guestGuard, safeReturnUrl } from './auth.guard';
import { AuthService } from './auth.service';

describe('guards', () => {
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    router = TestBed.inject(Router);
  });

  function signIn() {
    TestBed.inject(AuthService).login({ email: 'a@b.com', password: 'secret123' }).subscribe();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/login')
      .flush({ token: 'jwt', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
  }

  const run = (guard: typeof authGuard, url = '/expenses') =>
    TestBed.runInInjectionContext(() => guard({} as never, { url } as never));

  it('authGuard sends a signed-out user to /login and remembers the page', () => {
    const result = run(authGuard, '/expenses?page=2') as UrlTree;

    expect(router.serializeUrl(result)).toBe('/login?returnUrl=%2Fexpenses%3Fpage%3D2');
  });

  it('authGuard lets a signed-in user through', () => {
    signIn();
    expect(run(authGuard)).toBe(true);
  });

  it('guestGuard lets a signed-out user see the login page', () => {
    expect(run(guestGuard)).toBe(true);
  });

  it('guestGuard sends a signed-in user to the dashboard', () => {
    signIn();
    expect(router.serializeUrl(run(guestGuard) as UrlTree)).toBe('/dashboard');
  });
});

describe('safeReturnUrl', () => {
  it.each([
    ['/expenses', '/expenses'],
    ['/expenses?page=2', '/expenses?page=2'],
    ['/budgets/3', '/budgets/3'],
  ])('keeps the in-app path %s', (input, expected) => expect(safeReturnUrl(input)).toBe(expected));

  it.each([
    ['https://evil.example'],
    ['//evil.example'],
    ['/\\evil.example'],
    ['javascript:alert(1)'],
    ['expenses'],
    [''],
    [null],
    [undefined],
  ])('falls back to the dashboard for %s', (input) => expect(safeReturnUrl(input as string | null)).toBe('/dashboard'));
});
