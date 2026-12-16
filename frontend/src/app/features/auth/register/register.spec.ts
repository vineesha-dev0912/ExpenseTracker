import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Register } from './register';

describe('Register', () => {
  let fixture: ComponentFixture<Register>;
  let http: HttpTestingController;
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  const el = () => fixture.nativeElement as HTMLElement;
  const type = (selector: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const fill = (email: string, password: string, confirm: string) => {
    type('#email', email);
    type('#password', password);
    type('#confirmPassword', confirm);
  };
  const submit = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(Register);
    await fixture.whenStable();
  });

  it('does not call the API when the form is empty', async () => {
    await submit();

    http.expectNone('/api/auth/register');
    expect(el().textContent).toContain('Enter your email.');
    expect(el().textContent).toContain('Choose a password.');
  });

  it('requires at least 8 characters', async () => {
    fill('a@b.com', 'short', 'short');
    await submit();

    http.expectNone('/api/auth/register');
    expect(el().textContent).toContain('Use at least 8 characters.');
  });

  it('requires the two passwords to match', async () => {
    fill('a@b.com', 'secret123', 'secret124');
    await submit();

    http.expectNone('/api/auth/register');
    expect(el().textContent).toContain('The passwords do not match.');
  });

  it('creates the account, signs in and opens the dashboard', async () => {
    fill('new@b.com', 'secret123', 'secret123');
    await submit();

    const register = http.expectOne('/api/auth/register');
    expect(register.request.body).toEqual({ email: 'new@b.com', password: 'secret123' }); // the confirmation is not sent
    register.flush({ userId: 'u1', email: 'new@b.com' });
    http.expectOne('/api/auth/login').flush({ token: 'jwt', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
    await fixture.whenStable();

    expect(navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('shows the server message when the email is already used', async () => {
    fill('a@b.com', 'secret123', 'secret123');
    await submit();

    http.expectOne('/api/auth/register').flush('An account with this email already exists.', { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();

    expect(el().querySelector('[role=alert]')!.textContent).toContain('already exists');
    expect(el().querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
