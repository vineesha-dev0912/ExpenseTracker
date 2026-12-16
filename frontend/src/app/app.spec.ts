import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { App } from './app';
import { routes } from './app.routes';

describe('App routing', () => {
  async function start(url: string) {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    await fixture.whenStable();
    return { fixture, router };
  }

  it('sends a signed-out visitor from the dashboard to the login page, remembering the page', async () => {
    const { router, fixture } = await start('/dashboard');

    expect(router.url).toBe('/login?returnUrl=%2Fdashboard');
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')!.textContent).toContain('Sign in');
  });

  it('sends the root and unknown pages through the same guard', async () => {
    expect((await start('/')).router.url).toContain('/login');
    TestBed.resetTestingModule();
    expect((await start('/no/such/page')).router.url).toContain('/login');
  });

  it('shows the register page to signed-out visitors', async () => {
    const { router, fixture } = await start('/register');

    expect(router.url).toBe('/register');
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')!.textContent).toContain('Create your account');
  });
});
