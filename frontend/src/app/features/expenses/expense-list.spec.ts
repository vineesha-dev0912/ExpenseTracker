import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Category } from '../../core/models/category.models';
import { Expense, PagedResult } from '../../core/models/expense.models';
import { ExpenseList, queryFromParams } from './expense-list';

const CATEGORIES: Category[] = [
  { id: 'c-food', name: 'Food', isDefault: true },
  { id: 'c-bills', name: 'Bills', isDefault: true },
];

const expense = (n: number, over: Partial<Expense> = {}): Expense => ({
  id: `e${n}`,
  categoryId: 'c-food',
  categoryName: 'Food',
  amount: 100 + n,
  date: '2026-12-01',
  paymentMethod: 'Card',
  note: `note ${n}`,
  createdAt: '2026-12-01T10:00:00Z',
  ...over,
});

const page = (items: Expense[], over: Partial<PagedResult<Expense>> = {}): PagedResult<Expense> => ({
  items,
  page: 1,
  pageSize: 10,
  totalCount: items.length,
  totalPages: items.length ? 1 : 0,
  ...over,
});

describe('queryFromParams', () => {
  const params = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });

  it('uses defaults when the URL has no filters', () => {
    expect(queryFromParams(params({}))).toEqual({
      page: 1, pageSize: 10, categoryId: undefined, from: undefined, to: undefined, paymentMethod: undefined, search: undefined,
    });
  });

  it('reads every filter', () => {
    const q = queryFromParams(params({ page: '3', pageSize: '20', categoryId: 'c1', from: '2026-01-01', to: '2026-02-01', paymentMethod: 'Upi', search: 'tea' }));
    expect(q).toEqual({ page: 3, pageSize: 20, categoryId: 'c1', from: '2026-01-01', to: '2026-02-01', paymentMethod: 'Upi', search: 'tea' });
  });

  it('ignores junk so a hand-edited URL cannot break the page', () => {
    const q = queryFromParams(params({ page: '-4', pageSize: '9999', paymentMethod: 'Bitcoin' }));
    expect([q.page, q.pageSize, q.paymentMethod]).toEqual([1, 10, undefined]);
    expect(queryFromParams(params({ page: 'abc' })).page).toBe(1);
    expect(queryFromParams(params({ page: '2.5' })).page).toBe(1);
  });
});

describe('ExpenseList', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const settle = () => harness.fixture.whenStable();
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const listRequest = () => http.expectOne((r) => r.url === '/api/expenses');
  const button = (label: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => (b.textContent ?? '').trim() === label)!;

  async function open(url = '/expenses', result: PagedResult<Expense> = page([expense(1), expense(2)])): Promise<TestRequest> {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'expenses', component: ExpenseList }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, ExpenseList);
    http.expectOne('/api/categories').flush(CATEGORIES);
    const req = listRequest();
    req.flush(result);
    await settle();
    return req;
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('shows one row per expense with formatted date, category, note, method and amount', async () => {
    await open('/expenses', page([expense(1, { amount: 1234.5, note: 'coffee', paymentMethod: 'Upi', date: '2026-12-03' })]));

    const cells = Array.from(el().querySelectorAll('tbody td')).map((c) => c.textContent!.trim());
    expect(cells.slice(0, 5)).toEqual(['03 Dec 2026', 'Food', 'coffee', 'UPI', expect.stringMatching(/1,234\.50/)]);
  });

  it('shows a dash when an expense has no note', async () => {
    await open('/expenses', page([expense(1, { note: null })]));
    expect(el().querySelector('td.note')!.textContent!.trim()).toBe('—');
  });

  it('asks for the first page of 10 by default', async () => {
    const req = await open();
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('10');
    expect(req.request.params.has('search')).toBe(false);
  });

  it('restores filters from the URL, into both the request and the form fields', async () => {
    const req = await open('/expenses?page=2&pageSize=20&categoryId=c-bills&from=2026-11-01&to=2026-11-30&paymentMethod=Cash&search=rent',
      page([expense(1)], { page: 2, pageSize: 20, totalCount: 21, totalPages: 2 }));

    expect(req.request.params.keys().sort()).toEqual(['categoryId', 'from', 'page', 'pageSize', 'paymentMethod', 'search', 'to']);
    expect(el().querySelector<HTMLInputElement>('#f-search')!.value).toBe('rent');
    expect(el().querySelector<HTMLInputElement>('#f-from')!.value).toBe('2026-11-01');
    expect(el().querySelector<HTMLSelectElement>('#f-method')!.value).toBe('Cash');
    expect(el().querySelector<HTMLSelectElement>('#f-category')!.value).toBe('c-bills');
    expect(text()).toContain('Clear filters');
  });

  it('changes the URL and reloads, back on page 1, when a filter changes', async () => {
    await open('/expenses?page=3', page([expense(1)], { page: 3, totalCount: 25, totalPages: 3 }));

    const select = el().querySelector<HTMLSelectElement>('#f-method')!;
    select.value = 'Upi';
    select.dispatchEvent(new Event('change'));
    await wait(350);
    await settle();

    expect(router.url).toBe('/expenses?paymentMethod=Upi');
    const req = listRequest();
    expect(req.request.params.get('paymentMethod')).toBe('Upi');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(page([expense(2, { paymentMethod: 'Upi' })]));
  });

  it('waits for a pause in typing before searching', async () => {
    await open();

    const input = el().querySelector<HTMLInputElement>('#f-search')!;
    for (const value of ['c', 'co', 'cof']) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await wait(50);
    }
    http.expectNone((r) => r.url === '/api/expenses'); // still typing: no request yet

    await wait(350);
    await settle();
    expect(router.url).toBe('/expenses?search=cof');
    const req = listRequest();
    expect(req.request.params.get('search')).toBe('cof');
    req.flush(page([]));
  });

  it('clears all filters in one click', async () => {
    await open('/expenses?search=tea&paymentMethod=Cash&page=2', page([expense(1)], { page: 2, totalCount: 11, totalPages: 2 }));

    button('Clear filters').click();
    await settle();

    expect(router.url).toBe('/expenses');
    const req = listRequest();
    expect(req.request.params.keys().sort()).toEqual(['page', 'pageSize']);
    req.flush(page([expense(1)]));
  });

  it('says so when there are no expenses at all, with a link to add one', async () => {
    await open('/expenses', page([]));
    expect(text()).toContain('You have not added any expenses yet.');
    expect(el().querySelector('.state a')!.getAttribute('href')).toBe('/expenses/new');
  });

  it('says so when filters match nothing', async () => {
    await open('/expenses?search=zzz', page([]));
    expect(text()).toContain('No expenses match these filters.');
    expect(text()).not.toContain('You have not added any expenses yet.');
  });

  it('pages forward and back through the URL', async () => {
    await open('/expenses', page([expense(1)], { totalCount: 25, totalPages: 3 }));
    expect(text()).toContain('Page 1 of 3');
    expect(text()).toContain('25 expenses');
    expect(button('Previous').disabled).toBe(true);

    button('Next').click();
    await settle();
    expect(router.url).toBe('/expenses?page=2');
    listRequest().flush(page([expense(2)], { page: 2, totalCount: 25, totalPages: 3 }));
    await settle();
    expect(text()).toContain('Page 2 of 3');

    button('Previous').click();
    await settle();
    expect(router.url).toBe('/expenses'); // page 1 is the default, so it is left out of the URL
    listRequest().flush(page([expense(1)], { totalCount: 25, totalPages: 3 }));
  });

  it('disables Next on the last page', async () => {
    await open('/expenses?page=3', page([expense(1)], { page: 3, totalCount: 25, totalPages: 3 }));
    expect(button('Next').disabled).toBe(true);
    expect(button('Previous').disabled).toBe(false);
  });

  it('changes the page size and goes back to page 1', async () => {
    await open('/expenses?page=2', page([expense(1)], { page: 2, totalCount: 25, totalPages: 3 }));

    const select = el().querySelector<HTMLSelectElement>('.size select')!;
    select.value = '20';
    select.dispatchEvent(new Event('change'));
    await settle();

    expect(router.url).toBe('/expenses?pageSize=20');
    expect(listRequest().request.params.get('pageSize')).toBe('20');
  });

  it('asks before deleting, then deletes and reloads the list', async () => {
    await open('/expenses', page([expense(1), expense(2)]));

    el().querySelector<HTMLButtonElement>('tbody tr button.btn-danger-ghost')!.click();
    await settle();
    expect(text()).toContain('Delete this expense?');
    http.expectNone((r) => r.method === 'DELETE'); // nothing is deleted until confirmed

    button('Yes, delete').click();
    const del = http.expectOne('/api/expenses/e1');
    expect(del.request.method).toBe('DELETE');
    del.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    listRequest().flush(page([expense(2)]));
    await settle();
    expect(el().querySelectorAll('tbody tr').length).toBe(1);
    expect(text()).not.toContain('Delete this expense?');
  });

  it('can cancel a delete', async () => {
    await open();
    el().querySelector<HTMLButtonElement>('tbody tr button.btn-danger-ghost')!.click();
    await settle();
    button('Cancel').click();
    await settle();

    expect(text()).not.toContain('Delete this expense?');
    expect(el().querySelectorAll('tbody tr').length).toBe(2);
  });

  it('shows an error and keeps the row when a delete fails', async () => {
    await open();
    el().querySelector<HTMLButtonElement>('tbody tr button.btn-danger-ghost')!.click();
    await settle();
    button('Yes, delete').click();
    http.expectOne('/api/expenses/e1').flush({ title: 'Expense not found.', status: 404 }, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(el().querySelector('[role=alert]')!.textContent).toContain('Expense not found.');
    expect(el().querySelectorAll('tbody tr').length).toBe(2);
  });

  it('steps back a page when the last row of the last page is deleted', async () => {
    await open('/expenses?page=2', page([expense(11)], { page: 2, totalCount: 11, totalPages: 2 }));
    el().querySelector<HTMLButtonElement>('tbody tr button.btn-danger-ghost')!.click();
    await settle();
    button('Yes, delete').click();
    http.expectOne('/api/expenses/e11').flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    // the server now has 10 expenses, so page 2 is empty
    listRequest().flush(page([], { page: 2, totalCount: 10, totalPages: 1 }));
    await settle();

    expect(router.url).toBe('/expenses');
    const req = listRequest();
    expect(req.request.params.get('page')).toBe('1');
    req.flush(page([expense(1)], { totalCount: 10, totalPages: 1 }));
  });

  it('shows an error with a retry button when loading fails', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'expenses', component: ExpenseList }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/expenses', ExpenseList);
    http.expectOne('/api/categories').flush(CATEGORIES);
    listRequest().flush(null, { status: 500, statusText: 'Server Error' });
    await settle();
    expect(el().querySelector('[role=alert]')!.textContent).toContain('server had a problem');

    button('Try again').click();
    listRequest().flush(page([expense(1)]));
    await settle();
    expect(el().querySelector('[role=alert]')).toBeNull();
    expect(el().querySelectorAll('tbody tr').length).toBe(1);
  });

  it('still lists expenses when the categories fail to load', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'expenses', component: ExpenseList }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/expenses', ExpenseList);
    http.expectOne('/api/categories').flush(null, { status: 500, statusText: 'Server Error' });
    listRequest().flush(page([expense(1)]));
    await settle();

    expect(el().querySelectorAll('tbody tr').length).toBe(1);
  });
});
