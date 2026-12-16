import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, debounceTime, of, switchMap, tap } from 'rxjs';
import { CategoriesService } from '../../core/api/categories.service';
import { ExpensesService } from '../../core/api/expenses.service';
import { IsoDayPipe, MoneyPipe } from '../../core/format/format';
import { describeError } from '../../core/http/api-error';
import { Category } from '../../core/models/category.models';
import {
  Expense,
  ExpenseQuery,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  PagedResult,
  PaymentMethod,
} from '../../core/models/expense.models';

export const PAGE_SIZES = [10, 20, 50] as const;
const DEFAULT_PAGE_SIZE = 10;

/** Reads the filters out of the URL so a reload, a bookmark or the back button restores the same list. */
export function queryFromParams(params: { get(name: string): string | null }): ExpenseQuery {
  const page = Number(params.get('page'));
  const size = Number(params.get('pageSize'));
  const method = params.get('paymentMethod');
  return {
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    pageSize: (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE,
    categoryId: params.get('categoryId') || undefined,
    from: params.get('from') || undefined,
    to: params.get('to') || undefined,
    paymentMethod: (PAYMENT_METHODS as readonly string[]).includes(method ?? '') ? (method as PaymentMethod) : undefined,
    search: params.get('search') || undefined,
  };
}

@Component({
  selector: 'app-expense-list',
  imports: [ReactiveFormsModule, RouterLink, MoneyPipe, IsoDayPipe],
  templateUrl: './expense-list.html',
  styleUrl: './expense-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseList implements OnInit {
  private readonly expensesApi = inject(ExpensesService);
  private readonly categoriesApi = inject(CategoriesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly methods = PAYMENT_METHODS;
  protected readonly methodLabels = PAYMENT_METHOD_LABELS;

  protected readonly categories = signal<Category[]>([]);
  protected readonly result = signal<PagedResult<Expense> | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly filtersActive = signal(false);

  protected readonly filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
    categoryId: new FormControl('', { nonNullable: true }),
    paymentMethod: new FormControl('', { nonNullable: true }),
  });

  private readonly reload$ = new BehaviorSubject<void>(undefined);
  private currentQuery: ExpenseQuery = {};

  ngOnInit(): void {
    this.categoriesApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (list) => this.categories.set(list),
      error: () => this.categories.set([]), // the filters still work without category names
    });

    // The URL is the single source of truth: every change of filter or page is a navigation.
    combineLatest([this.route.queryParamMap, this.reload$])
      .pipe(
        tap(([params]) => {
          const q = queryFromParams(params);
          this.currentQuery = q;
          this.filtersActive.set(!!(q.search || q.from || q.to || q.categoryId || q.paymentMethod));
          this.filters.patchValue(
            {
              search: q.search ?? '',
              from: q.from ?? '',
              to: q.to ?? '',
              categoryId: q.categoryId ?? '',
              paymentMethod: q.paymentMethod ?? '',
            },
            { emitEvent: false },
          );
          this.loading.set(true);
          this.loadError.set(null);
        }),
        switchMap(() =>
          this.expensesApi.list(this.currentQuery).pipe(
            catchError((err: unknown) => {
              this.loadError.set(describeError(err, 'Could not load your expenses.'));
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.result.set(result);
        this.loading.set(false);
        // Deleted the last row of the last page: step back instead of showing an empty page.
        if (result && result.items.length === 0 && result.page > 1 && result.totalCount > 0) {
          this.goToPage(result.totalPages);
        }
      });

    // Typing in the filters changes the URL after a short pause, back on page 1.
    this.filters.valueChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      const clean = (v: string | undefined) => (v && v.trim() ? v.trim() : null);
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          search: clean(value.search),
          from: clean(value.from),
          to: clean(value.to),
          categoryId: clean(value.categoryId),
          paymentMethod: clean(value.paymentMethod),
          page: null,
        },
        queryParamsHandling: 'merge',
      });
    });
  }

  protected clearFilters(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { search: null, from: null, to: null, categoryId: null, paymentMethod: null, page: null },
      queryParamsHandling: 'merge',
    });
  }

  protected goToPage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page > 1 ? page : null },
      queryParamsHandling: 'merge',
    });
  }

  protected changePageSize(event: Event): void {
    const size = Number((event.target as HTMLSelectElement).value);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { pageSize: size === DEFAULT_PAGE_SIZE ? null : size, page: null },
      queryParamsHandling: 'merge',
    });
  }

  protected reload(): void {
    this.reload$.next();
  }

  protected askDelete(expense: Expense): void {
    this.actionError.set(null);
    this.deletingId.set(expense.id);
  }

  protected cancelDelete(): void {
    this.deletingId.set(null);
  }

  protected confirmDelete(expense: Expense): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set(null);
    this.expensesApi.remove(expense.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.deletingId.set(null);
        this.reload$.next();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.deletingId.set(null);
        this.actionError.set(describeError(err, 'Could not delete the expense.'));
      },
    });
  }
}
