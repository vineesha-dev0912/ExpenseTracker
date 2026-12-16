import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, map, of, switchMap, tap } from 'rxjs';
import { BudgetsService } from '../../core/api/budgets.service';
import { CategoriesService } from '../../core/api/categories.service';
import { MoneyPipe, addMonths, currentMonth, formatMoney, formatMonth, isMonth } from '../../core/format/format';
import { MAX_AMOUNT, maxTwoDecimals } from '../../core/forms/validators';
import { describeError } from '../../core/http/api-error';
import { BudgetOverview, BudgetProgress } from '../../core/models/budget.models';
import { Category } from '../../core/models/category.models';

const limitRules = [Validators.required, Validators.min(0.01), Validators.max(MAX_AMOUNT), maxTwoDecimals];

@Component({
  selector: 'app-budgets-page',
  imports: [ReactiveFormsModule, MoneyPipe],
  templateUrl: './budgets-page.html',
  styleUrl: './budgets-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetsPage implements OnInit {
  private readonly api = inject(BudgetsService);
  private readonly categoriesApi = inject(CategoriesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** The month on screen, "yyyy-MM". It comes from the URL (?month=2026-11). */
  protected readonly month = signal(currentMonth());
  protected readonly monthLabel = computed(() => formatMonth(this.month()));
  protected readonly isCurrentMonth = computed(() => this.month() === currentMonth());
  protected readonly firstDay = computed(() => `${this.month()}-01`);

  protected readonly overview = signal<BudgetOverview | null>(null);
  protected readonly categories = signal<Category[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly busy = signal(false);

  /** Categories that have no budget in force this month: the ones the add form offers. */
  protected readonly unbudgeted = computed(() => {
    const used = new Set(this.overview()?.items.map((i) => i.categoryId));
    return this.categories().filter((c) => !used.has(c.id));
  });
  protected readonly remaining = computed(() => {
    const o = this.overview();
    return o ? o.totalLimit - o.totalSpent : 0;
  });

  protected readonly editingId = signal<string | null>(null);
  protected readonly editLimit = new FormControl<number | null>(null, limitRules);

  protected readonly addForm = new FormGroup({
    categoryId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    limit: new FormControl<number | null>(null, limitRules),
  });

  private readonly reload$ = new BehaviorSubject<void>(undefined);

  ngOnInit(): void {
    this.categoriesApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (list) => this.categories.set(list),
      error: () => this.categories.set([]),
    });

    // The URL is the source of truth for the month; a bad ?month= falls back to this month.
    combineLatest([this.route.queryParamMap.pipe(map((p) => p.get('month'))), this.reload$])
      .pipe(
        map(([month]) => (isMonth(month) ? month : currentMonth())),
        tap((month) => {
          this.month.set(month);
          this.loading.set(true);
          this.loadError.set(null);
        }),
        switchMap((month) =>
          this.api.overview(month).pipe(
            catchError((err: unknown) => {
              this.loadError.set(describeError(err, 'Could not load your budgets.'));
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((overview) => {
        this.overview.set(overview);
        this.loading.set(false);
      });
  }

  protected goToMonth(month: string | null): void {
    if (!isMonth(month)) return;
    this.editingId.set(null);
    this.actionError.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { month: month === currentMonth() ? null : month },
      queryParamsHandling: 'merge',
    });
  }

  protected thisMonth(): void {
    this.goToMonth(currentMonth());
  }

  protected step(delta: number): void {
    this.goToMonth(addMonths(this.month(), delta));
  }

  protected onMonthPicked(event: Event): void {
    this.goToMonth((event.target as HTMLInputElement).value);
  }

  protected reload(): void {
    this.reload$.next();
  }

  /** Plain-words status. Colour alone is never the only signal. */
  protected statusText(item: BudgetProgress): string {
    switch (item.status) {
      case 'Over':
        return `Over budget by ${formatMoney(-item.remaining)}`;
      case 'Warning':
        return 'Close to the limit';
      default:
        return 'On track';
    }
  }

  /** The bar stops at 100%; the number next to it still shows the real percentage. */
  protected barWidth(item: BudgetProgress): number {
    return Math.max(0, Math.min(item.percentUsed, 100));
  }

  protected startEdit(item: BudgetProgress): void {
    this.actionError.set(null);
    this.editingId.set(item.budgetId);
    this.editLimit.setValue(item.monthlyLimit);
    this.editLimit.markAsUntouched();
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
  }

  /**
   * The new limit applies from the month on screen. If the budget in force started earlier, a new
   * budget is created for this month, so earlier months keep the limit they had.
   */
  protected saveEdit(item: BudgetProgress): void {
    if (this.busy()) return;
    if (this.editLimit.invalid) {
      this.editLimit.markAsTouched();
      return;
    }
    const limit = this.editLimit.value as number;
    const request =
      item.effectiveMonth.slice(0, 7) === this.month()
        ? this.api.update(item.budgetId, limit)
        : this.api.create({ categoryId: item.categoryId, monthlyLimit: limit, effectiveMonth: this.firstDay() });

    this.run(request, () => this.editingId.set(null), 'Could not change the limit.');
  }

  protected add(): void {
    if (this.busy()) return;
    if (this.addForm.invalid) {
      this.addForm.markAllAsTouched();
      return;
    }
    const { categoryId, limit } = this.addForm.getRawValue();
    this.run(
      this.api.create({ categoryId, monthlyLimit: limit as number, effectiveMonth: this.firstDay() }),
      () => this.addForm.reset({ categoryId: '', limit: null }),
      'Could not set the budget.',
    );
  }

  private run(request: ReturnType<BudgetsService['create']>, onSuccess: () => void, fallback: string): void {
    this.busy.set(true);
    this.actionError.set(null);
    request.subscribe({
      next: () => {
        onSuccess();
        this.busy.set(false);
        this.reload$.next();
      },
      error: (err: unknown) => {
        this.actionError.set(describeError(err, fallback));
        this.busy.set(false);
      },
    });
  }
}
