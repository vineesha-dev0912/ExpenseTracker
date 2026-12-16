import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { CategoriesService } from '../../core/api/categories.service';
import { ExpensesService } from '../../core/api/expenses.service';
import { todayIso } from '../../core/format/format';
import { describeError } from '../../core/http/api-error';
import { Category } from '../../core/models/category.models';
import { ExpenseInput, PAYMENT_METHODS, PAYMENT_METHOD_LABELS, PaymentMethod } from '../../core/models/expense.models';

export const MAX_NOTE = 500;
export const MAX_AMOUNT = 9_999_999_999_999.99;

/** At most two decimal places (money). Works on cents to avoid 0.1 + 0.2 style float noise. */
export function maxTwoDecimals(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (typeof value !== 'number' || Number.isNaN(value)) return null;
  const cents = value * 100;
  return Math.abs(cents - Math.round(cents)) < 1e-6 ? null : { decimals: true };
}

/** The API rejects dates before 2000. */
export function notBeforeYear2000(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return typeof value === 'string' && value !== '' && value < '2000-01-01' ? { tooOld: true } : null;
}

@Component({
  selector: 'app-expense-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './expense-form.html',
  styleUrl: './expense-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseForm implements OnInit {
  private readonly expensesApi = inject(ExpensesService);
  private readonly categoriesApi = inject(CategoriesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly methods = PAYMENT_METHODS;
  protected readonly methodLabels = PAYMENT_METHOD_LABELS;
  protected readonly maxNote = MAX_NOTE;

  protected readonly id = this.route.snapshot.paramMap.get('id');
  protected readonly isEdit = this.id !== null;

  protected readonly categories = signal<Category[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    amount: [null as number | null, [Validators.required, Validators.min(0.01), Validators.max(MAX_AMOUNT), maxTwoDecimals]],
    date: [todayIso(), [Validators.required, notBeforeYear2000]],
    categoryId: ['', [Validators.required]],
    paymentMethod: ['Cash' as PaymentMethod, [Validators.required]],
    note: ['', [Validators.maxLength(MAX_NOTE)]],
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);

    forkJoin({
      categories: this.categoriesApi.list(),
      expense: this.id ? this.expensesApi.get(this.id) : of(null),
    }).subscribe({
      next: ({ categories, expense }) => {
        this.categories.set(categories);
        if (expense) {
          this.form.setValue({
            amount: expense.amount,
            date: expense.date,
            categoryId: expense.categoryId,
            paymentMethod: expense.paymentMethod,
            note: expense.note ?? '',
          });
        }
        this.loading.set(false);
      },
      error: (err: unknown) => {
        const missing = (err as { status?: number }).status === 404;
        this.loadError.set(missing ? 'This expense no longer exists.' : describeError(err, 'Could not load the form.'));
        this.loading.set(false);
      },
    });
  }

  protected submit(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const input: ExpenseInput = {
      categoryId: value.categoryId,
      amount: value.amount as number,
      date: value.date,
      paymentMethod: value.paymentMethod,
      note: value.note.trim() || null,
    };

    this.saving.set(true);
    this.error.set(null);

    const request = this.id ? this.expensesApi.update(this.id, input) : this.expensesApi.create(input);
    request.subscribe({
      next: () => void this.router.navigate(['/expenses']),
      error: (err: unknown) => {
        this.error.set(describeError(err, 'Could not save the expense.'));
        this.saving.set(false);
      },
    });
  }
}
