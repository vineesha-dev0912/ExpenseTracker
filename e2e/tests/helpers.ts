import { expect, Page } from '@playwright/test';

export const PASSWORD = 'E2e-Pass-12345';

/** A fresh email for each test, so tests never share a user. */
export const newEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;

/** Creates an account through the real register page and lands on the dashboard. */
export async function register(page: Page, email = newEmail()): Promise<string> {
  await page.goto('/register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  return email;
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** Opens the add-expense form from the header and saves one expense. */
export async function addExpense(page: Page, e: { amount: string; category: string; note?: string; method?: string }) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Expenses' }).click();
  await page.getByRole('link', { name: 'Add expense' }).first().click();
  await page.getByLabel('Amount').fill(e.amount);
  await page.getByLabel('Category').selectOption({ label: e.category });
  if (e.method) await page.getByLabel('Payment method').selectOption({ label: e.method });
  if (e.note) await page.getByLabel('Note').fill(e.note);
  await page.getByRole('button', { name: 'Add expense' }).click();
  await expect(page.getByRole('heading', { name: 'Expenses' })).toBeVisible();
}

export const goTo = (page: Page, name: 'Dashboard' | 'Expenses' | 'Categories' | 'Budgets') =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
