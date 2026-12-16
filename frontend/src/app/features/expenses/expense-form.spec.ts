import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { todayIso } from '../../core/format/format';
import { Category } from '../../core/models/category.models';
import { Expense } from '../../core/models/expense.models';
import { maxTwoDecimals, notBeforeYear2000 } from '../../core/forms/validators';
import { ExpenseForm } from './expense-form';
import { FormControl } from '@angular/forms';

const CATEGORIES: Category[] = [
  { id: 'c-food', name: 'Food', isDefault: true },
  { id: 'c-pets', name: 'Pets', isDefault: false },
];

const EXISTING: Expense = {
  id: 'e1', categoryId: 'c-pets', categoryName: 'Pets', amount: 40.5, date: '2026-11-20',
  paymentMethod: 'Upi', note: 'vet visit', createdAt: '2026-11-20T10:00:00Z',
};

describe('validators', () => {
  it.each([[1, true], [12.5, true], [0.01, true], [10.55, true], [19.99, true], [0.1 + 0.2, true], [1.234, false], [0.001, false]])(
    'maxTwoDecimals(%s) valid=%s',
    (value, valid) => expect(maxTwoDecimals(new FormControl(value)) === null).toBe(valid),
  );

  it('ignores empty values (the required rule handles those)', () => {
    expect(maxTwoDecimals(new FormControl(null))).toBeNull();
  });

  it.each([['2026-12-01', true], ['2000-01-01', true], ['1999-12-31', false], ['', true]])('notBeforeYear2000(%s) valid=%s', (value, valid) =>
    expect(notBeforeYear2000(new FormControl(value)) === null).toBe(valid),
  );
});

describe('ExpenseForm', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let navigate: ReturnType<typeof vi.spyOn>;

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const settle = () => harness.fixture.whenStable();
  const field = <T extends HTMLElement>(selector: string) => el().querySelector<T>(selector)!;
  const type = (selector: string, value: string) => {
    const input = field<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const choose = (selector: string, value: string) => {
    const select = field<HTMLSelectElement>(selector);
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const submit = async () => {
    field('form').dispatchEvent(new Event('submit'));
    await settle();
  };

  async function open(url: string, existing?: Expense) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'expenses/new', component: ExpenseForm },
          { path: 'expenses/:id/edit', component: ExpenseForm },
          { path: 'expenses', component: ExpenseForm },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, ExpenseForm);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http.expectOne('/api/categories').flush(CATEGORIES);
    if (existing) http.expectOne(`/api/expenses/${existing.id}`).flush(existing);
    await settle();
  }

  beforeEach(() => TestBed.resetTestingModule());

  describe('adding', () => {
    beforeEach(() => open('/expenses/new'));

    it('starts with today, Cash and no category chosen', () => {
      expect(field<HTMLInputElement>('#date').value).toBe(todayIso());
      expect(field<HTMLSelectElement>('#method').value).toBe('Cash');
      expect(field<HTMLSelectElement>('#category').value).toBe('');
      expect(text()).toContain('Add expense');
    });

    it('lists the default and custom categories', () => {
      const names = Array.from(field('#category').querySelectorAll('option')).map((o) => o.textContent!.trim());
      expect(names).toEqual(['Choose a category', 'Food', 'Pets']);
    });

    it('does not call the API while required fields are missing', async () => {
      await submit();

      http.expectNone('/api/expenses');
      expect(text()).toContain('Enter the amount.');
      expect(text()).toContain('Choose a category.');
      expect(navigate).not.toHaveBeenCalled();
    });

    it.each([['0', 'must be greater than 0'], ['-5', 'must be greater than 0'], ['10.123', 'at most 2 decimal places']])(
      'rejects an amount of %s',
      async (amount, message) => {
        type('#amount', amount);
        choose('#category', 'c-food');
        await submit();

        http.expectNone('/api/expenses');
        expect(text()).toContain(message);
      },
    );

    it('rejects a missing or ancient date', async () => {
      type('#amount', '10');
      choose('#category', 'c-food');
      type('#date', '');
      await submit();
      expect(text()).toContain('Choose a date.');

      type('#date', '1990-01-01');
      await submit();
      expect(text()).toContain('The date is not valid.');
      http.expectNone('/api/expenses');
    });

    it('stops notes at 500 characters and shows a counter', async () => {
      type('#note', 'hello');
      await settle();
      expect(text()).toContain('5 / 500');
      expect(field<HTMLTextAreaElement>('#note').maxLength).toBe(500);
    });

    it('creates the expense with the right body and returns to the list', async () => {
      type('#amount', '250.75');
      type('#date', '2026-12-05');
      choose('#category', 'c-pets');
      choose('#method', 'Card');
      type('#note', '  dog food  ');
      await submit();

      const req = http.expectOne('/api/expenses');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ categoryId: 'c-pets', amount: 250.75, date: '2026-12-05', paymentMethod: 'Card', note: 'dog food' });
      req.flush({ ...EXISTING, id: 'new' });
      await settle();

      expect(navigate).toHaveBeenCalledWith(['/expenses']);
    });

    it('sends a blank note as null', async () => {
      type('#amount', '10');
      choose('#category', 'c-food');
      type('#note', '   ');
      await submit();

      expect(http.expectOne('/api/expenses').request.body.note).toBeNull();
    });

    it('shows the server message and stays on the page when saving fails', async () => {
      type('#amount', '10');
      choose('#category', 'c-food');
      await submit();
      http.expectOne('/api/expenses').flush({ title: 'Category does not exist.', status: 400 }, { status: 400, statusText: 'Bad Request' });
      await settle();

      expect(field('[role=alert]').textContent).toContain('Category does not exist.');
      expect(field<HTMLButtonElement>('button[type=submit]').disabled).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('does not send twice while a save is running', async () => {
      type('#amount', '10');
      choose('#category', 'c-food');
      await submit();
      await submit();

      expect(http.match('/api/expenses')).toHaveLength(1);
      expect(field<HTMLButtonElement>('button[type=submit]').disabled).toBe(true);
    });
  });

  describe('editing', () => {
    it('loads the expense into the form', async () => {
      await open('/expenses/e1/edit', EXISTING);

      expect(text()).toContain('Edit expense');
      expect(field<HTMLInputElement>('#amount').value).toBe('40.5');
      expect(field<HTMLInputElement>('#date').value).toBe('2026-11-20');
      expect(field<HTMLSelectElement>('#category').value).toBe('c-pets');
      expect(field<HTMLSelectElement>('#method').value).toBe('Upi');
      expect(field<HTMLTextAreaElement>('#note').value).toBe('vet visit');
    });

    it('saves changes with PUT', async () => {
      await open('/expenses/e1/edit', EXISTING);
      type('#amount', '45');
      await submit();

      const req = http.expectOne('/api/expenses/e1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ categoryId: 'c-pets', amount: 45, date: '2026-11-20', paymentMethod: 'Upi', note: 'vet visit' });
      req.flush(EXISTING);
      await settle();
      expect(navigate).toHaveBeenCalledWith(['/expenses']);
    });

    it('says so when the expense no longer exists', async () => {
      TestBed.configureTestingModule({
        providers: [provideRouter([{ path: 'expenses/:id/edit', component: ExpenseForm }]), provideHttpClient(), provideHttpClientTesting()],
      });
      http = TestBed.inject(HttpTestingController);
      harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/expenses/gone/edit', ExpenseForm);
      http.expectOne('/api/categories').flush(CATEGORIES);
      http.expectOne('/api/expenses/gone').flush({ title: 'Expense not found.' }, { status: 404, statusText: 'Not Found' });
      await settle();

      expect(text()).toContain('This expense no longer exists.');
      expect(el().querySelector('form')).toBeNull();
      expect(el().querySelector('.state a')!.getAttribute('href')).toBe('/expenses');
    });
  });
});
