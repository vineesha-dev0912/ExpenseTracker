import { expect, test } from '@playwright/test';
import { PASSWORD, newEmail, register, signIn } from './helpers';

test('a wrong password is refused with a clear message, the right one signs in', async ({ page }) => {
  const email = await register(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await signIn(page, email, 'not-the-password');
  await expect(page.getByRole('alert')).toContainText('Invalid email or password.');
  await expect(page).toHaveURL(/\/login/);

  await signIn(page, email, PASSWORD);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
});

test('registering the same email twice is refused', async ({ page }) => {
  const email = await register(page);
  await page.getByRole('button', { name: 'Sign out' }).click();

  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('alert')).toContainText('An account with this email already exists.');
});

test('protected pages send a signed-out visitor to the login page and back again afterwards', async ({ page }) => {
  const email = await register(page);
  await page.getByRole('button', { name: 'Sign out' }).click();

  await page.goto('/budgets?month=2026-03');
  await expect(page).toHaveURL(/\/login\?returnUrl=/);

  await signIn(page, email);
  await expect(page).toHaveURL(/\/budgets\?month=2026-03$/);
  await expect(page.getByRole('heading', { name: 'Budgets' })).toBeVisible();
});

test('the token lives in memory only: a refresh signs the user out and nothing is stored in the browser', async ({ page }) => {
  await register(page);

  const stored = await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }));
  expect(stored).toEqual({ local: [], session: [] });

  await page.reload();
  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fdashboard/);
});

test('the sign-in form checks its fields before calling the server', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Enter your email.')).toBeVisible();
  await expect(page.getByText('Enter your password.')).toBeVisible();

  await page.getByLabel('Email').fill(newEmail().replace('@', ''));
  await page.getByLabel('Password', { exact: true }).fill('x');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
});
