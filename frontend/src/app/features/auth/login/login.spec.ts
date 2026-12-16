import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Login } from './login';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let http: HttpTestingController;
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  const el = () => fixture.nativeElement as HTMLElement;
  const type = (selector: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };

  async function create(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('does not call the API and shows messages when the form is empty', async () => {
    await create();
    await submit();

    http.expectNone('/api/auth/login');
    expect(el().textContent).toContain('Enter your email.');
    expect(el().textContent).toContain('Enter your password.');
  });

  it('rejects a malformed email', async () => {
    await create();
    type('#email', 'not-an-email');
    type('#password', 'secret123');
    await submit();

    http.expectNone('/api/auth/login');
    expect(el().textContent).toContain('Enter a valid email address.');
  });

  it('signs in and goes to the dashboard', async () => {
    await create();
    type('#email', 'a@b.com');
    type('#password', 'secret123');
    await submit();

    http.expectOne('/api/auth/login').flush({ token: 'jwt', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
    await fixture.whenStable();

    expect(navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('returns to the page the user came from', async () => {
    await create({ returnUrl: '/expenses?page=2' });
    type('#email', 'a@b.com');
    type('#password', 'secret123');
    await submit();
    http.expectOne('/api/auth/login').flush({ token: 'jwt', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });

    expect(navigateByUrl).toHaveBeenCalledWith('/expenses?page=2');
  });

  it('ignores a return URL that leaves the app', async () => {
    await create({ returnUrl: 'https://evil.example' });
    type('#email', 'a@b.com');
    type('#password', 'secret123');
    await submit();
    http.expectOne('/api/auth/login').flush({ token: 'jwt', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });

    expect(navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('shows the server message for a wrong password and re-enables the button', async () => {
    await create();
    type('#email', 'a@b.com');
    type('#password', 'wrong-pass');
    await submit();

    expect(el().querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true); // while the request runs
    http.expectOne('/api/auth/login').flush('Invalid email or password.', { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();

    expect(el().querySelector('[role=alert]')!.textContent).toContain('Invalid email or password.');
    expect(el().querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('does not send a second request while one is running', async () => {
    await create();
    type('#email', 'a@b.com');
    type('#password', 'secret123');
    await submit();
    await submit();

    expect(http.match('/api/auth/login')).toHaveLength(1);
  });

  it('explains when the session ended', async () => {
    await create({ reason: 'expired' });
    expect(el().querySelector('[role=status]')!.textContent).toContain('session ended');
  });

  it('can show and hide the password', async () => {
    await create();
    const input = el().querySelector<HTMLInputElement>('#password')!;
    expect(input.type).toBe('password');

    el().querySelector<HTMLButtonElement>('.link-button')!.click();
    await fixture.whenStable();
    expect(input.type).toBe('text');
  });
});
