import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentMonth, formatMonthShort } from '../../core/format/format';
import { CategoryBreakdown, CategoryTotal, MonthTotal, Summary } from '../../core/models/report.models';
import { Dashboard } from './dashboard';
import { periodRange } from './dashboard.logic';

const mocks = vi.hoisted(() => ({ charts: [] as { config: any; destroyed: boolean }[] }));

vi.mock('chart.js', () => {
  class Chart {
    static register = vi.fn();
    destroyed = false;
    constructor(public canvas: unknown, public config: any) {
      mocks.charts.push(this);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  return { Chart, ArcElement: {}, BarElement: {}, DoughnutController: {}, BarController: {}, CategoryScale: {}, LinearScale: {}, Tooltip: {} };
});

const cat = (id: string, name: string, total: number, percent: number, count = 1): CategoryTotal => ({
  categoryId: id, categoryName: name, total, percent, count,
});

const ITEMS = [cat('c1', 'Food', 600, 40, 6), cat('c2', 'Bills', 450, 30, 1), cat('c3', 'Transport', 300, 20, 3), cat('c4', 'Health', 150, 10, 1)];
const breakdown = (items = ITEMS, from = '2026-12-01', to = '2026-12-31'): CategoryBreakdown => ({
  from, to, totalSpend: items.reduce((s, i) => s + i.total, 0), items,
});
const summary = (over: Partial<Summary> = {}): Summary => ({
  month: '2026-12-01', totalSpend: 1500, expenseCount: 11, previousMonthTotal: 1000, changePercent: 50, ...over,
});
const TREND: MonthTotal[] = [
  { month: '2026-07', total: 0, count: 0 }, { month: '2026-08', total: 0, count: 0 }, { month: '2026-09', total: 250, count: 2 },
  { month: '2026-10', total: 800, count: 5 }, { month: '2026-11', total: 1000, count: 7 }, { month: '2026-12', total: 1500, count: 11 },
];

describe('Dashboard', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => (el().textContent ?? '').replace(/\s+/g, ' ');
  const settle = () => harness.fixture.whenStable();
  const first = (url: string) => http.expectOne((r) => r.url === url);
  const button = (label: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.trim() === label)!;
  const type = (selector: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  interface Answers {
    summary?: Summary | null;
    breakdown?: CategoryBreakdown | null;
    top?: CategoryBreakdown | null;
    trend?: MonthTotal[] | null;
  }

  /** Opens the dashboard and answers its four report requests. A null answer fails that request. */
  async function open(url = '/dashboard', answers: Answers = {}) {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'dashboard', component: Dashboard }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, Dashboard);

    const reply = (req: TestRequest, value: object | null) =>
      value === null ? req.flush(null, { status: 500, statusText: 'Server Error' }) : req.flush(value);

    const requests = {
      summary: first('/api/reports/summary'),
      breakdown: first('/api/reports/category-breakdown'),
      top: first('/api/reports/top-categories'),
      trend: first('/api/reports/trend'),
    };
    reply(requests.summary, answers.summary === undefined ? summary() : answers.summary);
    reply(requests.breakdown, answers.breakdown === undefined ? breakdown() : answers.breakdown);
    reply(requests.top, answers.top === undefined ? breakdown() : answers.top);
    reply(requests.trend, answers.trend === undefined ? TREND : answers.trend);
    await settle();
    return requests;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    mocks.charts.length = 0;
  });

  describe('this month', () => {
    it('asks for this month and shows the total, last month and the number of expenses', async () => {
      const { summary: req } = await open();

      expect(req.request.params.get('month')).toBe(`${currentMonth()}-01`);
      expect(text()).toMatch(/Spent in .*₹1,500\.00/);
      expect(text()).toMatch(/Last month\s*₹1,000\.00/);
      expect(text()).toMatch(/Expenses this month\s*11/);
    });

    it('shows higher spending with an arrow and words', async () => {
      await open();
      const change = el().querySelector('.change')!;
      expect(change.textContent).toContain('50% higher than last month');
      expect(change.classList.contains('up')).toBe(true);
      expect(change.querySelector('[aria-hidden=true]')!.textContent).toBe('▲');
    });

    it('shows lower spending', async () => {
      await open('/dashboard', { summary: summary({ changePercent: -25.5 }) });
      const change = el().querySelector('.change')!;
      expect(change.textContent).toContain('25.5% lower than last month');
      expect(change.classList.contains('down')).toBe(true);
    });

    it('says when there is nothing to compare with', async () => {
      await open('/dashboard', { summary: summary({ changePercent: null, previousMonthTotal: 0 }) });
      expect(el().querySelector('.change')!.textContent).toContain('No spending last month to compare with');
    });

    it('shows an error with a retry button, without breaking the rest of the page', async () => {
      await open('/dashboard', { summary: null });

      expect(el().querySelector('.stats [role=alert]')!.textContent).toContain('server had a problem');
      expect(text()).toContain('Spending by category');
      expect(el().querySelectorAll('.legend li')).toHaveLength(4);

      button('Try again').click();
      first('/api/reports/summary').flush(summary());
      await settle();
      expect(el().querySelector('.stats [role=alert]')).toBeNull();
      expect(text()).toMatch(/₹1,500\.00/);
    });
  });

  describe('spending by category', () => {
    it('asks for this month by default', async () => {
      const { breakdown: req, top } = await open();
      const range = periodRange('month', null);

      expect([req.request.params.get('from'), req.request.params.get('to')]).toEqual([range.from, range.to]);
      expect(top.request.params.get('limit')).toBe('5');
    });

    it('lists every category with its amount and share, and the total', async () => {
      await open();
      const rows = Array.from(el().querySelectorAll('.legend li')).map((li) => li.textContent!.replace(/\s+/g, ' ').trim());

      expect(rows[0]).toMatch(/Food\s*₹600\.00\s*40%/);
      expect(rows[1]).toMatch(/Bills\s*₹450\.00\s*30%/);
      expect(rows).toHaveLength(4);
      expect(el().querySelector('.total-line')!.textContent).toMatch(/Total: ₹1,500\.00/);
    });

    it('draws a doughnut with one slice per category, in the legend colours', async () => {
      await open();
      const donut = mocks.charts.find((c) => c.config.type === 'doughnut')!;

      expect(donut.config.data.labels).toEqual(['Food', 'Bills', 'Transport', 'Health']);
      expect(donut.config.data.datasets[0].data).toEqual([600, 450, 300, 150]);
      const swatches = Array.from(el().querySelectorAll<HTMLElement>('.swatch')).map((s) => s.style.background);
      expect(swatches).toHaveLength(4);
      expect(new Set(swatches).size).toBe(4);
      expect(donut.config.options.plugins.legend.display).toBe(false);
    });

    it('formats the tooltip as money with the share', async () => {
      await open();
      const donut = mocks.charts.find((c) => c.config.type === 'doughnut')!;
      const label = donut.config.options.plugins.tooltip.callbacks.label({ label: 'Food', raw: 600, dataIndex: 0 });
      expect(label).toMatch(/Food: ₹600\.00 \(40%\)/);
    });

    it('describes the donut for screen readers', async () => {
      await open();
      const canvas = el().querySelector('.donut canvas')!;
      expect(canvas.getAttribute('aria-label')).toBe('Spending by category: Food 40%, Bills 30%, Transport 20%, Health 10%');
    });

    it('folds a long tail of categories into "Everything else"', async () => {
      const many = Array.from({ length: 11 }, (_, i) => cat(`c${i}`, `Cat ${i + 1}`, 100 - i, 9));
      await open('/dashboard', { breakdown: breakdown(many) });

      const rows = Array.from(el().querySelectorAll('.legend-name')).map((n) => n.textContent);
      expect(rows).toHaveLength(8);
      expect(rows[7]).toBe('Everything else');
    });

    it('says so when there is no spending in the period, and draws no chart', async () => {
      await open('/dashboard', { breakdown: breakdown([]), top: breakdown([]) });

      expect(text()).toContain('No spending in this period.');
      expect(el().querySelector('.donut')).toBeNull();
      expect(mocks.charts.some((c) => c.config.type === 'doughnut')).toBe(false);
    });

    it('shows an error with a retry button when the breakdown fails, and still shows the top list', async () => {
      await open('/dashboard', { breakdown: null });

      expect(el().querySelector('#donut-title')!.closest('section')!.querySelector('[role=alert]')!.textContent).toContain('server had a problem');
      expect(el().querySelectorAll('.top-list li')).toHaveLength(4);

      button('Try again').click();
      first('/api/reports/category-breakdown').flush(breakdown());
      first('/api/reports/top-categories').flush(breakdown());
      await settle();
      expect(el().querySelectorAll('.legend li')).toHaveLength(4);
    });
  });

  describe('top categories', () => {
    it('ranks them with amount, share and count', async () => {
      await open();
      const items = Array.from(el().querySelectorAll('.top-list li'));

      expect(items[0].textContent).toMatch(/1\s*Food\s*₹600\.00/);
      expect(items[0].textContent).toContain('40% of spending · 6 expenses');
      expect(items[1].textContent).toContain('30% of spending · 1 expense');   // singular
      expect(items[0].querySelector<HTMLElement>('.top-fill')!.style.width).toBe('40%');
    });

    it('keeps a tiny share visible in the bar', async () => {
      await open('/dashboard', { top: breakdown([cat('c1', 'Big', 999, 99.9), cat('c2', 'Tiny', 1, 0.1)]) });
      const fills = Array.from(el().querySelectorAll<HTMLElement>('.top-fill')).map((f) => f.style.width);
      expect(fills).toEqual(['99.9%', '2%']);
    });
  });

  describe('choosing the period', () => {
    it('this month is selected at first', async () => {
      await open();
      expect(button('This month').getAttribute('aria-pressed')).toBe('true');
      expect(button('Last 3 months').getAttribute('aria-pressed')).toBe('false');
    });

    it('last 3 months changes the URL and reloads both category reports for that range', async () => {
      await open();
      button('Last 3 months').click();
      await settle();

      expect(router.url).toBe('/dashboard?period=3months');
      const range = periodRange('3months', null);
      const req = first('/api/reports/category-breakdown');
      expect([req.request.params.get('from'), req.request.params.get('to')]).toEqual([range.from, range.to]);
      const top = first('/api/reports/top-categories');
      expect(top.request.params.get('from')).toBe(range.from);
      req.flush(breakdown(ITEMS, range.from, range.to));
      top.flush(breakdown(ITEMS, range.from, range.to));
      await settle();

      expect(button('Last 3 months').getAttribute('aria-pressed')).toBe('true');
      expect(el().querySelector<HTMLInputElement>('#range-from')!.value).toBe(range.from);
    });

    it('does not reload the this-month total or the trend when the period changes', async () => {
      await open();
      button('Last 3 months').click();
      await settle();

      http.expectNone((r) => r.url === '/api/reports/summary');
      http.expectNone((r) => r.url === '/api/reports/trend');
      http.match((r) => r.url.startsWith('/api/reports/'));
    });

    it('goes back to this month with a clean URL', async () => {
      await open('/dashboard?period=3months');
      button('This month').click();
      await settle();

      expect(router.url).toBe('/dashboard');
      http.match((r) => r.url.startsWith('/api/reports/'));
    });

    it('applies a custom range from the two dates', async () => {
      await open();
      type('#range-from', '2026-01-10');
      type('#range-to', '2026-03-20');
      el().querySelector('form.custom')!.dispatchEvent(new Event('submit'));
      await settle();

      expect(router.url).toBe('/dashboard?period=custom&from=2026-01-10&to=2026-03-20');
      const req = first('/api/reports/category-breakdown');
      expect([req.request.params.get('from'), req.request.params.get('to')]).toEqual(['2026-01-10', '2026-03-20']);
      http.match((r) => r.url.startsWith('/api/reports/'));
      expect(button('Custom range').getAttribute('aria-pressed')).toBe('true');
    });

    it('restores a custom range from the URL', async () => {
      const { breakdown: req } = await open('/dashboard?period=custom&from=2026-01-01&to=2026-03-31');

      expect([req.request.params.get('from'), req.request.params.get('to')]).toEqual(['2026-01-01', '2026-03-31']);
      expect(button('Custom range').getAttribute('aria-pressed')).toBe('true');
      expect(el().querySelector<HTMLInputElement>('#range-from')!.value).toBe('2026-01-01');
    });

    it('treats a broken URL as this month', async () => {
      const { breakdown: req } = await open('/dashboard?period=custom&from=nope&to=never');
      const range = periodRange('month', null);
      expect([req.request.params.get('from'), req.request.params.get('to')]).toEqual([range.from, range.to]);
      expect(button('This month').getAttribute('aria-pressed')).toBe('true');
    });

    it.each([
      ['2026-03-20', '2026-01-10', 'cannot be before'],
      ['', '2026-01-10', 'Choose both dates'],
      ['2026-01-10', '', 'Choose both dates'],
      ['2010-01-01', '2026-01-10', '5 years or less'],
    ])('rejects a custom range from "%s" to "%s"', async (from, to, message) => {
      await open();
      type('#range-from', from);
      type('#range-to', to);
      el().querySelector('form.custom')!.dispatchEvent(new Event('submit'));
      await settle();

      expect(el().querySelector('.period [role=alert]')!.textContent).toContain(message);
      expect(router.url).toBe('/dashboard');
      http.expectNone((r) => r.url.startsWith('/api/reports/'));
    });
  });

  describe('monthly trend', () => {
    it('asks for 6 months by default and draws a bar chart with one bar per month', async () => {
      const { trend } = await open();

      expect(trend.request.params.get('months')).toBe('6');
      const bar = mocks.charts.find((c) => c.config.type === 'bar')!;
      expect(bar.config.data.labels).toEqual(TREND.map((m) => formatMonthShort(m.month)));   // en-GB writes "Sept", so compare with the app's own formatter
      expect(bar.config.data.labels[0]).toBe('Jul 2026');
      expect(bar.config.data.labels[5]).toBe('Dec 2026');
      expect(bar.config.data.datasets[0].data).toEqual([0, 0, 250, 800, 1000, 1500]);
      expect(bar.config.options.scales.y.beginAtZero).toBe(true);
    });

    it('formats axis ticks and tooltips as money', async () => {
      await open();
      const bar = mocks.charts.find((c) => c.config.type === 'bar')!;
      expect(bar.config.options.scales.y.ticks.callback(1500)).toMatch(/₹.*1\.5K/);
      expect(bar.config.options.plugins.tooltip.callbacks.label({ raw: 1500 })).toMatch(/₹1,500\.00/);
    });

    it('also offers the numbers as a table for screen readers', async () => {
      await open();
      const rows = Array.from(el().querySelectorAll('table.sr-only tbody tr')).map((r) =>
        Array.from(r.querySelectorAll('td')).map((c) => c.textContent!.trim()),
      );

      expect(rows).toHaveLength(6);
      expect(rows[5]).toEqual(['2026-12', expect.stringMatching(/₹1,500\.00/), '11']);
      expect(el().querySelector('.trend canvas')!.getAttribute('aria-label')).toContain('Dec 2026 ₹1,500.00');
    });

    it('changes the number of months', async () => {
      await open();
      const select = el().querySelector<HTMLSelectElement>('.trend-select select')!;
      select.value = '12';
      select.dispatchEvent(new Event('change'));

      const req = first('/api/reports/trend');
      expect(req.request.params.get('months')).toBe('12');
      req.flush([{ month: '2026-12', total: 10, count: 1 }]);
      await settle();
      expect(el().querySelectorAll('table.sr-only tbody tr')).toHaveLength(1);
      expect(text()).toContain('last 12 months');
    });

    it('says so when there was no spending, and draws no chart', async () => {
      await open('/dashboard', { trend: TREND.map((m) => ({ ...m, total: 0, count: 0 })) });
      expect(text()).toContain('No spending in the last 6 months.');
      expect(mocks.charts.some((c) => c.config.type === 'bar')).toBe(false);
    });

    it('shows an error with a retry button, and the rest of the page still works', async () => {
      await open('/dashboard', { trend: null });
      expect(el().querySelector('#trend-title')!.closest('section')!.querySelector('[role=alert]')!.textContent).toContain('server had a problem');
      expect(el().querySelectorAll('.legend li')).toHaveLength(4);

      button('Try again').click();
      first('/api/reports/trend').flush(TREND);
      await settle();
      expect(mocks.charts.some((c) => c.config.type === 'bar')).toBe(true);
    });
  });

  it('keeps quick links to the other pages', async () => {
    await open();
    const hrefs = Array.from(el().querySelectorAll('.links a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/expenses', '/categories', '/budgets']);
  });

  it('shows who is signed in', async () => {
    await open();
    expect(el().querySelector('h1')!.textContent).toBe('Dashboard');
  });
});
