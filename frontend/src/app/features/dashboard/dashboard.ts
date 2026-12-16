import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ChartConfiguration } from 'chart.js';
import { distinctUntilChanged, map } from 'rxjs';
import { ReportsService } from '../../core/api/reports.service';
import { AuthService } from '../../core/auth/auth.service';
import { TREND_COLOR } from '../../core/charts/palette';
import {
  MoneyPipe,
  currentMonth,
  formatCompactMoney,
  formatMoney,
  formatMonth,
  formatMonthShort,
} from '../../core/format/format';
import { CategoryBreakdown, MonthTotal, Summary } from '../../core/models/report.models';
import { Widget } from '../../core/state/widget';
import { AppChart } from '../../shared/chart/app-chart';
import { DateRange, MAX_RANGE_DAYS, Period, daysBetween, describeChange, parsePeriod, periodRange, toSlices } from './dashboard.logic';

export const TREND_OPTIONS = [3, 6, 12] as const;

@Component({
  selector: 'app-dashboard',
  imports: [ReactiveFormsModule, RouterLink, MoneyPipe, AppChart],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard implements OnInit {
  private readonly reports = inject(ReportsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly email = inject(AuthService).email;
  protected readonly trendOptions = TREND_OPTIONS;

  // ---- this month ----
  protected readonly thisMonth = currentMonth();
  protected readonly thisMonthLabel = formatMonth(this.thisMonth);
  protected readonly summary = new Widget<Summary>();
  protected readonly change = computed(() => {
    const s = this.summary.data();
    return s ? describeChange(s) : null;
  });

  // ---- period for the category charts ----
  protected readonly period = signal<Period>('month');
  protected readonly range = signal<DateRange>(periodRange('month', null));
  protected readonly breakdown = new Widget<CategoryBreakdown>();
  protected readonly top = new Widget<CategoryBreakdown>();

  protected readonly customForm = new FormGroup({
    from: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    to: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly customError = signal<string | null>(null);

  protected readonly slices = computed(() => toSlices(this.breakdown.data()?.items ?? []));
  protected readonly donut = computed<ChartConfiguration>(() => {
    const slices = this.slices();
    return {
      type: 'doughnut',
      data: {
        labels: slices.map((s) => s.label),
        datasets: [{ data: slices.map((s) => s.value), backgroundColor: slices.map((s) => s.color), borderColor: '#ffffff', borderWidth: 2 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { display: false }, // the list beside the chart is the legend
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${formatMoney(Number(ctx.raw))} (${slices[ctx.dataIndex]?.percent ?? 0}%)`,
            },
          },
        },
      },
    };
  });
  protected readonly donutLabel = computed(() =>
    `Spending by category: ${this.slices().map((s) => `${s.label} ${s.percent}%`).join(', ')}`,
  );

  // ---- trend ----
  protected readonly trendMonths = signal<number>(6);
  protected readonly trend = new Widget<MonthTotal[]>();
  protected readonly trendChart = computed<ChartConfiguration>(() => {
    const rows = this.trend.data() ?? [];
    return {
      type: 'bar',
      data: {
        labels: rows.map((r) => formatMonthShort(r.month)),
        datasets: [{ data: rows.map((r) => r.total), backgroundColor: TREND_COLOR, borderRadius: 4, maxBarThickness: 48 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => ` ${formatMoney(Number(ctx.raw))}` } },
        },
        scales: {
          y: { beginAtZero: true, ticks: { callback: (value) => formatCompactMoney(Number(value)) } },
        },
      },
    };
  });
  protected readonly trendLabel = computed(() =>
    `Monthly spending, last ${this.trendMonths()} months: ${(this.trend.data() ?? []).map((r) => `${formatMonthShort(r.month)} ${formatMoney(r.total)}`).join(', ')}`,
  );
  protected readonly trendHasSpend = computed(() => (this.trend.data() ?? []).some((r) => r.total > 0));

  /** Sections of the app, kept as quick links under the charts. */
  protected readonly links = [
    { title: 'Expenses', text: 'Add, edit and search your spending.', to: '/expenses' },
    { title: 'Categories', text: 'Group your spending your own way.', to: '/categories' },
    { title: 'Budgets', text: 'Set monthly limits and see how much is left.', to: '/budgets' },
  ];

  ngOnInit(): void {
    this.loadSummary();
    this.loadTrend();

    // The period lives in the URL (?period=3months, or ?period=custom&from=&to=), so a reload keeps it.
    this.route.queryParamMap
      .pipe(
        map((params) => parsePeriod(params)),
        distinctUntilChanged((a, b) => a.period === b.period && a.custom?.from === b.custom?.from && a.custom?.to === b.custom?.to),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ period, custom }) => {
        this.period.set(period);
        const range = periodRange(period, custom);
        this.range.set(range);
        this.customForm.patchValue({ from: custom?.from ?? range.from, to: custom?.to ?? range.to }, { emitEvent: false });
        this.customError.set(null);
        this.loadCategories();
      });

    this.destroyRef.onDestroy(() => [this.summary, this.breakdown, this.top, this.trend].forEach((w) => w.cancel()));
  }

  protected loadSummary(): void {
    this.summary.load(this.reports.summary(this.thisMonth), 'Could not load this month’s total.');
  }

  protected loadCategories(): void {
    const { from, to } = this.range();
    this.breakdown.load(this.reports.categoryBreakdown(from, to), 'Could not load the category breakdown.');
    this.top.load(this.reports.topCategories(from, to, 5), 'Could not load the top categories.');
  }

  protected loadTrend(): void {
    this.trend.load(this.reports.trend(this.trendMonths()), 'Could not load the monthly trend.');
  }

  protected choosePeriod(period: Exclude<Period, 'custom'>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { period: period === 'month' ? null : period, from: null, to: null },
      queryParamsHandling: 'merge',
    });
  }

  protected applyCustom(): void {
    const { from, to } = this.customForm.getRawValue();
    if (this.customForm.invalid) {
      this.customForm.markAllAsTouched();
      this.customError.set('Choose both dates.');
      return;
    }
    if (from > to) {
      this.customError.set('The end date cannot be before the start date.');
      return;
    }
    if (daysBetween(from, to) >= MAX_RANGE_DAYS) {
      this.customError.set('Choose a range of 5 years or less.');
      return;
    }
    this.customError.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { period: 'custom', from, to },
      queryParamsHandling: 'merge',
    });
  }

  protected changeTrendMonths(event: Event): void {
    this.trendMonths.set(Number((event.target as HTMLSelectElement).value));
    this.loadTrend();
  }

  protected barWidth(percent: number): number {
    return Math.max(2, Math.min(percent, 100)); // keep tiny shares visible
  }
}
