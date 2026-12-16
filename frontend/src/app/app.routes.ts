import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Sign in · Expense Tracker',
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    title: 'Create account · Expense Tracker',
    loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'expenses',
        title: 'Expenses · Expense Tracker',
        loadComponent: () => import('./features/expenses/expense-list').then((m) => m.ExpenseList),
      },
      {
        path: 'expenses/new',
        title: 'Add expense · Expense Tracker',
        loadComponent: () => import('./features/expenses/expense-form').then((m) => m.ExpenseForm),
      },
      {
        path: 'expenses/:id/edit',
        title: 'Edit expense · Expense Tracker',
        loadComponent: () => import('./features/expenses/expense-form').then((m) => m.ExpenseForm),
      },
      {
        path: 'categories',
        title: 'Categories · Expense Tracker',
        loadComponent: () => import('./features/categories/categories-page').then((m) => m.CategoriesPage),
      },
      {
        path: 'budgets',
        title: 'Budgets · Expense Tracker',
        loadComponent: () => import('./features/budgets/budgets-page').then((m) => m.BudgetsPage),
      },
      {
        path: 'dashboard',
        title: 'Dashboard · Expense Tracker',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
