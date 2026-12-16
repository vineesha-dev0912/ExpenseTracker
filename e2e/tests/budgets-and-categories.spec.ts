import { expect, test } from '@playwright/test';
import { addExpense, goTo, register } from './helpers';

test('a budget tracks spending and turns "over budget" when the limit is passed', async ({ page }) => {
  await register(page);

  await goTo(page, 'Budgets');
  await page.getByLabel('Category').selectOption({ label: 'Food' });
  await page.getByLabel('Monthly limit').fill('1000');
  await page.getByRole('button', { name: 'Set budget' }).click();

  const food = page.locator('.budget', { has: page.getByRole('heading', { name: 'Food' }) });
  await expect(food).toContainText('On track');
  await expect(food).toContainText('0%');

  await addExpense(page, { amount: '850', category: 'Food' });
  await goTo(page, 'Budgets');
  await expect(food).toContainText('Close to the limit');
  await expect(food).toContainText('85%');
  await expect(food.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '85');

  await addExpense(page, { amount: '300', category: 'Food' });
  await goTo(page, 'Budgets');
  await expect(food).toContainText(/Over budget by .*150\.00/);
  await expect(food).toContainText('115%');
  await expect(food.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');   // the bar stops at 100%
});

test('a category with expenses cannot be deleted; an empty one can', async ({ page }) => {
  await register(page);

  await goTo(page, 'Categories');
  for (const name of ['Pets', 'Books']) {
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByRole('button', { name: 'Add category' }).click();
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }

  await addExpense(page, { amount: '75', category: 'Pets', note: 'dog food' });
  await goTo(page, 'Categories');

  await page.getByRole('button', { name: 'Delete Pets' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.getByRole('alert')).toContainText('has expenses');
  await expect(page.getByRole('button', { name: 'Rename Pets' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete Books' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.getByRole('button', { name: 'Rename Books' })).toHaveCount(0);
});

test('default categories cannot be renamed or deleted, and duplicate names are refused', async ({ page }) => {
  await register(page);
  await goTo(page, 'Categories');

  await expect(page.getByRole('button', { name: 'Rename Food' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete Food' })).toHaveCount(0);

  await page.getByLabel('Name', { exact: true }).fill('food');
  await page.getByRole('button', { name: 'Add category' }).click();
  await expect(page.getByRole('alert')).toContainText('already exists');
});

test('the expense list pages through the URL, searches notes, and each user only sees their own', async ({ page, browser }) => {
  await register(page);
  for (let i = 1; i <= 11; i++) {
    await addExpense(page, { amount: String(i * 10), category: 'Food', note: i === 11 ? 'unique-needle' : `item ${i}` });
  }

  await expect(page.getByText('Page 1 of 2', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible();

  await page.getByLabel('Search notes').fill('unique-needle');
  await expect(page).toHaveURL(/search=unique-needle/);
  await expect(page.getByRole('row', { name: /unique-needle/ })).toBeVisible();
  await expect(page.getByText('1 expense', { exact: true })).toBeVisible();

  // Someone else sees none of it.
  const other = await browser.newPage({ baseURL: page.url().split('/expenses')[0] });
  await register(other);
  await goTo(other, 'Expenses');
  await expect(other.getByText('You have not added any expenses yet.')).toBeVisible();
  await other.close();
});
