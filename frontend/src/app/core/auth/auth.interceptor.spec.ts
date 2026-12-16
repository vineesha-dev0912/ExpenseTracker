import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  function signIn() {
    auth.login({ email: 'a@b.com', password: 'secret123' }).subscribe();
    controller.expectOne('/api/auth/login').flush({ token: 'jwt-1', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
  }

  it('adds the bearer token to API calls', () => {
    signIn();
    http.get('/api/expenses').subscribe();

    expect(controller.expectOne('/api/expenses').request.headers.get('Authorization')).toBe('Bearer jwt-1');
  });

  it('sends no header when signed out', () => {
    http.get('/api/categories').subscribe();

    expect(controller.expectOne('/api/categories').request.headers.has('Authorization')).toBe(false);
  });

  it('never sends the token to another site', () => {
    signIn();
    http.get('https://other.example.com/steal').subscribe();

    expect(controller.expectOne('https://other.example.com/steal').request.headers.has('Authorization')).toBe(false);
  });

  it('signs the user out when the API answers 401', () => {
    signIn();
    const expired = vi.spyOn(auth, 'sessionExpired').mockImplementation(() => undefined);
    let status = 0;

    http.get('/api/expenses').subscribe({ error: (e) => (status = e.status) });
    controller.expectOne('/api/expenses').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(expired).toHaveBeenCalledOnce();
    expect(status).toBe(401); // the caller still sees the error
  });

  it('does not treat a wrong password as an expired session', () => {
    const expired = vi.spyOn(auth, 'sessionExpired').mockImplementation(() => undefined);

    auth.login({ email: 'a@b.com', password: 'wrong' }).subscribe({ error: () => undefined });
    controller.expectOne('/api/auth/login').flush('Invalid email or password.', { status: 401, statusText: 'Unauthorized' });

    expect(expired).not.toHaveBeenCalled();
  });

  it.each([403, 404, 409, 500])('leaves a %i alone', (status) => {
    signIn();
    const expired = vi.spyOn(auth, 'sessionExpired').mockImplementation(() => undefined);

    http.get('/api/expenses').subscribe({ error: () => undefined });
    controller.expectOne('/api/expenses').flush(null, { status, statusText: 'Error' });

    expect(expired).not.toHaveBeenCalled();
  });

  it('ignores a 401 from another site', () => {
    const expired = vi.spyOn(auth, 'sessionExpired').mockImplementation(() => undefined);

    http.get('https://other.example.com/x').subscribe({ error: () => undefined });
    controller.expectOne('https://other.example.com/x').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(expired).not.toHaveBeenCalled();
  });
});
