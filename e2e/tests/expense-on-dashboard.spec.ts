import { expect, test } from '@playwright/test';
import { addExpense, goTo, register } from './helpers';

// The critical path from the project plan:
// register -> (signed in) -> add an expense -> see it on the dashboard.
test('a new user registers, adds an expense and sees it on the dashboard', async ({ page }) => {
  const email = await register(page);

  // A new account starts empty.
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  await expect(page.getByText('No spending in this period.').first()).toBeVisible();

  await addExpense(page, { amount: '250.50', category: 'Food', note: 'lunch with the team', method: 'UPI' });

  // It is in the list ...
  const row = page.getByRole('row', { name: /lunch with the team/ });
  await expect(row).toContainText('Food');
  await expect(row).toContainText('UPI');
  await expect(row).toContainText('₹250.50');

  // ... and on the dashboard: the month total, the donut legend and the top list.
  await goTo(page, 'Dashboard');
  await expect(page.getByText('₹250.50').first()).toBeVisible();
  await expect(page.getByText('Expenses this month')).toBeVisible();
  const legend = page.getByRole('list', { name: 'Categories' });
  await expect(legend).toContainText('Food');
  await expect(legend).toContainText('100%');
  await expect(page.getByRole('img', { name: /Spending by category: Food 100%/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /Monthly spending, last 6 months/ })).toBeVisible();
});

test('an expense can be edited and deleted, and the dashboard follows', async ({ page }) => {
  await register(page);
  await addExpense(page, { amount: '100', category: 'Transport', note: 'cab' });

  await page.getByRole('row', { name: /cab/ }).getByRole('link', { name: /Edit expense/ }).click();
  await page.getByLabel('Amount').fill('180');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('row', { name: /cab/ })).toContainText('₹180.00');

  await page.getByRole('row', { name: /cab/ }).getByRole('button', { name: /Delete expense/ }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.getByText('You have not added any expenses yet.')).toBeVisible();

  await goTo(page, 'Dashboard');
  await expect(page.getByText('No spending in this period.').first()).toBeVisible();
});

test('the expense form refuses an amount of zero and one with three decimals', async ({ page }) => {
  await register(page);
  await goTo(page, 'Expenses');
  await page.getByRole('link', { name: 'Add expense' }).first().click();

  await page.getByLabel('Category').selectOption({ label: 'Food' });
  await page.getByLabel('Amount').fill('0');
  await page.getByRole('button', { name: 'Add expense' }).click();
  await expect(page.getByText('The amount must be greater than 0.')).toBeVisible();

  await page.getByLabel('Amount').fill('10.123');
  await page.getByRole('button', { name: 'Add expense' }).click();
  await expect(page.getByText('Use at most 2 decimal places.')).toBeVisible();
  await expect(page).toHaveURL(/\/expenses\/new$/);
});
