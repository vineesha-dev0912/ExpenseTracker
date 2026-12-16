import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../core/auth/auth.service';
import { Shell } from './shell';

describe('Shell', () => {
  it('shows who is signed in and signs out on click', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const auth = TestBed.inject(AuthService);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    auth.login({ email: 'me@b.com', password: 'secret123' }).subscribe();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/login')
      .flush({ token: 'jwt', expiresAt: new Date(Date.now() + 3_600_000).toISOString() });

    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.user-email')!.textContent).toContain('me@b.com');
    expect(el.querySelector('nav a')!.textContent).toContain('Dashboard');

    el.querySelector<HTMLButtonElement>('.btn-ghost')!.click();
    expect(auth.isAuthenticated()).toBe(false);
  });
});
