import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { addMonths, currentMonth } from '../../core/format/format';
import { BudgetOverview, BudgetProgress } from '../../core/models/budget.models';
import { Category } from '../../core/models/category.models';
import { BudgetsPage } from './budgets-page';

const CATEGORIES: Category[] = [
  { id: 'c-food', name: 'Food', isDefault: true },
  { id: 'c-bills', name: 'Bills', isDefault: true },
  { id: 'c-shop', name: 'Shopping', isDefault: true },
  { id: 'c-health', name: 'Health', isDefault: true },
];

const FOOD: BudgetProgress = { budgetId: 'b1', categoryId: 'c-food', categoryName: 'Food', monthlyLimit: 500, effectiveMonth: '2026-10-01', spent: 450, remaining: 50, percentUsed: 90, status: 'Warning' };
const BILLS: BudgetProgress = { budgetId: 'b2', categoryId: 'c-bills', categoryName: 'Bills', monthlyLimit: 1000, effectiveMonth: '2026-11-01', spent: 250, remaining: 750, percentUsed: 25, status: 'Ok' };
const SHOP: BudgetProgress = { budgetId: 'b3', categoryId: 'c-shop', categoryName: 'Shopping', monthlyLimit: 300, effectiveMonth: '2026-11-01', spent: 330, remaining: -30, percentUsed: 110, status: 'Over' };

const overview = (items: BudgetProgress[], month = '2026-11-01'): BudgetOverview => ({
  month,
  totalLimit: items.reduce((s, i) => s + i.monthlyLimit, 0),
  totalSpent: items.reduce((s, i) => s + i.spent, 0),
  items,
});

describe('BudgetsPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const settle = () => harness.fixture.whenStable();
  const overviewRequest = () => http.expectOne((r) => r.url === '/api/budgets');
  const card = (name: string) =>
    Array.from(el().querySelectorAll<HTMLElement>('.budget')).find((c) => c.querySelector('h2')!.textContent!.trim() === name)!;
  const button = (label: string, root: ParentNode = el()) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim() === label || (b.textContent ?? '').trim() === label,
    )!;
  const type = (selector: string, value: string, root: ParentNode = el()) => {
    const input = root.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  async function open(url = '/budgets?month=2026-11', data: BudgetOverview = overview([FOOD, BILLS, SHOP])): Promise<TestRequest> {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'budgets', component: BudgetsPage }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, BudgetsPage);
    http.expectOne('/api/categories').flush(CATEGORIES);
    const req = overviewRequest();
    req.flush(data);
    await settle();
    return req;
  }

  beforeEach(() => TestBed.resetTestingModule());

  describe('showing budgets', () => {
    it('asks for the month in the URL', async () => {
      const req = await open('/budgets?month=2026-11');
      expect(req.request.params.get('month')).toBe('2026-11-01');
      expect(text()).toContain('November 2026');
    });

    it('uses this month when the URL has none, or has junk', async () => {
      const req = await open('/budgets');
      expect(req.request.params.get('month')).toBe(`${currentMonth()}-01`);
      TestBed.resetTestingModule();
      const junk = await open('/budgets?month=banana');
      expect(junk.request.params.get('month')).toBe(`${currentMonth()}-01`);
    });

    it('shows one card per budget with spent, limit, percent and what is left', async () => {
      await open();

      const bills = card('Bills');
      expect(bills.textContent).toMatch(/250\.00/);
      expect(bills.textContent).toMatch(/1,000\.00/);
      expect(bills.textContent).toContain('25%');
      expect(bills.textContent).toMatch(/Left:.*750\.00/);
      expect(el().querySelectorAll('.budget').length).toBe(3);
    });

    it('marks each status with a class, plain words and a progress bar', async () => {
      await open();

      expect(card('Bills').classList.contains('status-ok')).toBe(true);
      expect(card('Bills').querySelector('.pill')!.textContent).toContain('On track');
      expect(card('Food').classList.contains('status-warning')).toBe(true);
      expect(card('Food').querySelector('.pill')!.textContent).toContain('Close to the limit');
      expect(card('Shopping').classList.contains('status-over')).toBe(true);
      expect(card('Shopping').querySelector('.pill')!.textContent).toMatch(/Over budget by.*30\.00/);

      const bar = card('Food').querySelector('[role=progressbar]')!;
      expect(bar.getAttribute('aria-valuenow')).toBe('90');
      expect(bar.getAttribute('aria-valuetext')).toBe('90% used');
      expect(card('Food').querySelector<HTMLElement>('.bar-fill')!.style.width).toBe('90%');
    });

    it('stops the bar at 100% but still shows the real percentage when over budget', async () => {
      await open();

      const shop = card('Shopping');
      expect(shop.querySelector<HTMLElement>('.bar-fill')!.style.width).toBe('100%');
      expect(shop.querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('100');
      expect(shop.textContent).toContain('110%');
      expect(shop.textContent).toMatch(/Over by.*30\.00/);
    });

    it('shows the totals', async () => {
      await open();
      const totals = el().querySelector('.totals')!.textContent!;
      expect(totals).toMatch(/1,800\.00/);   // 500 + 1000 + 300
      expect(totals).toMatch(/1,030\.00/);   // 450 + 250 + 330
      expect(totals).toMatch(/Left.*770\.00/);
    });

    it('says "Over by" in the totals when the combined spend passes the combined limit', async () => {
      await open('/budgets?month=2026-11', overview([SHOP]));
      expect(el().querySelector('.totals')!.textContent).toMatch(/Over by.*30\.00/);
    });

    it('says so when there are no budgets yet', async () => {
      await open('/budgets?month=2026-11', overview([]));
      expect(text()).toContain('No budgets for November 2026 yet.');
      expect(el().querySelector('.totals')).toBeNull();
    });

    it('shows an error with a retry button when loading fails', async () => {
      TestBed.configureTestingModule({
        providers: [provideRouter([{ path: 'budgets', component: BudgetsPage }]), provideHttpClient(), provideHttpClientTesting()],
      });
      http = TestBed.inject(HttpTestingController);
      harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/budgets?month=2026-11', BudgetsPage);
      http.expectOne('/api/categories').flush(CATEGORIES);
      overviewRequest().flush(null, { status: 500, statusText: 'Server Error' });
      await settle();
      expect(el().querySelector('[role=alert]')!.textContent).toContain('server had a problem');

      button('Try again').click();
      overviewRequest().flush(overview([BILLS]));
      await settle();
      expect(el().querySelector('[role=alert]')).toBeNull();
      expect(el().querySelectorAll('.budget').length).toBe(1);
    });
  });

  describe('choosing a month', () => {
    it('steps to the next and previous month through the URL', async () => {
      await open('/budgets?month=2020-11');

      button('Next month').click();
      await settle();
      expect(router.url).toBe('/budgets?month=2020-12');
      expect(overviewRequest().request.params.get('month')).toBe('2020-12-01');
      http.match('/api/budgets');

      button('Previous month').click();
      await settle();
      expect(router.url).toBe('/budgets?month=2020-11');
    });

    it('steps across a year boundary', async () => {
      await open('/budgets?month=2020-12');
      button('Next month').click();
      await settle();
      expect(router.url).toBe('/budgets?month=2021-01');
    });

    it('jumps to a month picked in the month field', async () => {
      await open('/budgets?month=2020-11');
      const input = el().querySelector<HTMLInputElement>('#month-picker')!;
      input.value = '2020-03';
      input.dispatchEvent(new Event('change'));
      await settle();

      expect(router.url).toBe('/budgets?month=2020-03');
    });

    it('ignores an empty or invalid pick', async () => {
      await open('/budgets?month=2020-11');
      const input = el().querySelector<HTMLInputElement>('#month-picker')!;
      input.value = '';
      input.dispatchEvent(new Event('change'));
      await settle();

      expect(router.url).toBe('/budgets?month=2020-11');
    });

    it('stepping onto the current month leaves the URL clean', async () => {
      await open(`/budgets?month=${addMonths(currentMonth(), -1)}`);
      button('Next month').click();
      await settle();
      expect(router.url).toBe('/budgets');
    });

    it('offers "This month" only when another month is shown, and leaves the URL clean', async () => {
      await open('/budgets?month=2020-05');
      expect(button('This month')).toBeDefined();

      button('This month').click();
      await settle();
      expect(router.url).toBe('/budgets');
      overviewRequest().flush(overview([]));
      await settle();
      expect(button('This month')).toBeUndefined();
    });
  });

  describe('changing a limit', () => {
    it('updates the budget in place when it started in the month on screen', async () => {
      await open();
      button('Change limit for Bills').click();
      await settle();

      const input = card('Bills').querySelector<HTMLInputElement>('input')!;
      expect(input.value).toBe('1000');
      type('input', '1200', card('Bills'));
      card('Bills').querySelector('form')!.dispatchEvent(new Event('submit'));

      const req = http.expectOne('/api/budgets/b2');
      expect([req.request.method, req.request.body]).toEqual(['PUT', { monthlyLimit: 1200 }]);
      req.flush({});
      await settle();

      overviewRequest().flush(overview([FOOD, { ...BILLS, monthlyLimit: 1200 }, SHOP]));
      await settle();
      expect(card('Bills').textContent).toMatch(/1,200\.00/);
      expect(card('Bills').querySelector('form')).toBeNull();
    });

    it('creates a new budget for this month when the current one started earlier, so earlier months keep their limit', async () => {
      await open();   // FOOD started in 2026-10, we are looking at 2026-11
      button('Change limit for Food').click();
      await settle();
      type('input', '650.50', card('Food'));
      card('Food').querySelector('form')!.dispatchEvent(new Event('submit'));

      const req = http.expectOne('/api/budgets');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ categoryId: 'c-food', monthlyLimit: 650.5, effectiveMonth: '2026-11-01' });
      http.expectNone('/api/budgets/b1');
      req.flush({});
    });

    it('says from when the new limit applies', async () => {
      await open();
      button('Change limit for Food').click();
      await settle();
      expect(text()).toContain('Applies from November 2026 onwards.');
    });

    it.each([['0', 'greater than 0'], ['-10', 'greater than 0'], ['', 'greater than 0'], ['12.345', 'at most 2 decimal places']])(
      'rejects a limit of "%s" without calling the API',
      async (value, message) => {
        await open();
        button('Change limit for Bills').click();
        await settle();
        type('input', value, card('Bills'));
        card('Bills').querySelector('form')!.dispatchEvent(new Event('submit'));
        await settle();

        http.expectNone((r) => r.method !== 'GET');
        expect(card('Bills').textContent).toContain(message);
      },
    );

    it('can be cancelled', async () => {
      await open();
      button('Change limit for Bills').click();
      await settle();
      button('Cancel', card('Bills')).click();
      await settle();

      http.expectNone((r) => r.method !== 'GET');
      expect(card('Bills').querySelector('form')).toBeNull();
    });

    it('shows the server message when saving fails and keeps the form open', async () => {
      await open();
      button('Change limit for Bills').click();
      await settle();
      type('input', '1200', card('Bills'));
      card('Bills').querySelector('form')!.dispatchEvent(new Event('submit'));
      http.expectOne('/api/budgets/b2').flush({ title: 'Budget not found.', status: 404 }, { status: 404, statusText: 'Not Found' });
      await settle();

      expect(el().querySelector('[role=alert]')!.textContent).toContain('Budget not found.');
      expect(card('Bills').querySelector('form')).not.toBeNull();
    });
  });

  describe('setting a new budget', () => {
    const form = () => el().querySelector<HTMLFormElement>('section form')!;
    const choose = (value: string) => {
      const select = el().querySelector<HTMLSelectElement>('#b-category')!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
    };

    it('only offers categories without a budget this month', async () => {
      await open();   // Food, Bills and Shopping already have one; Health does not
      const options = Array.from(el().querySelectorAll('#b-category option')).map((o) => o.textContent!.trim());
      expect(options).toEqual(['Choose a category', 'Health']);
    });

    it('creates the budget from the month on screen, then reloads', async () => {
      await open();
      choose('c-health');
      type('#b-limit', '800');
      form().dispatchEvent(new Event('submit'));

      const req = http.expectOne('/api/budgets');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ categoryId: 'c-health', monthlyLimit: 800, effectiveMonth: '2026-11-01' });
      req.flush({});
      await settle();

      const health: BudgetProgress = { budgetId: 'b4', categoryId: 'c-health', categoryName: 'Health', monthlyLimit: 800, effectiveMonth: '2026-11-01', spent: 0, remaining: 800, percentUsed: 0, status: 'Ok' };
      overviewRequest().flush(overview([FOOD, BILLS, SHOP, health]));
      await settle();

      expect(card('Health')).toBeDefined();
      expect(text()).toContain('Every category already has a budget this month.');
    });

    it('does not call the API without a category and a valid limit', async () => {
      await open();
      form().dispatchEvent(new Event('submit'));
      await settle();
      expect(text()).toContain('Choose a category.');
      expect(text()).toContain('greater than 0');

      choose('c-health');
      type('#b-limit', '1.999');
      form().dispatchEvent(new Event('submit'));
      await settle();
      expect(text()).toContain('at most 2 decimal places');
      http.expectNone((r) => r.method !== 'GET');
    });

    it('shows the server message when it is rejected', async () => {
      await open();
      choose('c-health');
      type('#b-limit', '800');
      form().dispatchEvent(new Event('submit'));
      http.expectOne('/api/budgets').flush(
        { title: 'A budget for this category and month already exists. Update it instead.', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
      await settle();

      expect(el().querySelector('[role=alert]')!.textContent).toContain('already exists');
      expect(el().querySelector<HTMLInputElement>('#b-limit')!.value).toBe('800');   // what was typed is kept
    });

    it('does not send twice while a request is running', async () => {
      await open();
      choose('c-health');
      type('#b-limit', '800');
      form().dispatchEvent(new Event('submit'));
      form().dispatchEvent(new Event('submit'));

      expect(http.match('/api/budgets').filter((r) => r.request.method === 'POST')).toHaveLength(1);
    });
  });
});
