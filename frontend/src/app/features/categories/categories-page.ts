import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormControl, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { CategoriesService } from '../../core/api/categories.service';
import { describeError } from '../../core/http/api-error';
import { Category } from '../../core/models/category.models';

export const MAX_CATEGORY_NAME = 50;

/** Spaces only is not a name. */
export function notBlank(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.trim() === '' ? { blank: true } : null;
}

const byName = (a: Category, b: Category) => a.name.localeCompare(b.name);

@Component({
  selector: 'app-categories-page',
  imports: [ReactiveFormsModule],
  templateUrl: './categories-page.html',
  styleUrl: './categories-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoriesPage implements OnInit {
  private readonly api = inject(CategoriesService);

  protected readonly maxLength = MAX_CATEGORY_NAME;
  protected readonly categories = signal<Category[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  /** Error from add / rename / delete, shown above the list. */
  protected readonly actionError = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly defaults = computed(() => this.categories().filter((c) => c.isDefault));
  protected readonly custom = computed(() => this.categories().filter((c) => !c.isDefault));

  protected readonly newName = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, notBlank, Validators.maxLength(MAX_CATEGORY_NAME)],
  });

  protected readonly editingId = signal<string | null>(null);
  protected readonly editName = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, notBlank, Validators.maxLength(MAX_CATEGORY_NAME)],
  });

  protected readonly deletingId = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.list().subscribe({
      next: (list) => {
        this.categories.set(list);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loadError.set(describeError(err, 'Could not load your categories.'));
        this.loading.set(false);
      },
    });
  }

  protected add(): void {
    if (this.busy()) return;
    if (this.newName.invalid) {
      this.newName.markAsTouched();
      return;
    }
    this.run(this.api.create(this.newName.value.trim()), (created) => {
      this.categories.update((list) => [...list, created].sort(byName));
      this.newName.reset('');
    }, 'Could not add the category.');
  }

  protected startEdit(category: Category): void {
    this.actionError.set(null);
    this.deletingId.set(null);
    this.editingId.set(category.id);
    this.editName.setValue(category.name);
    this.editName.markAsUntouched();
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
  }

  protected saveEdit(category: Category): void {
    if (this.busy()) return;
    if (this.editName.invalid) {
      this.editName.markAsTouched();
      return;
    }
    this.run(this.api.update(category.id, this.editName.value.trim()), (updated) => {
      this.categories.update((list) => list.map((c) => (c.id === updated.id ? updated : c)).sort(byName));
      this.editingId.set(null);
    }, 'Could not rename the category.');
  }

  protected askDelete(category: Category): void {
    this.actionError.set(null);
    this.editingId.set(null);
    this.deletingId.set(category.id);
  }

  protected cancelDelete(): void {
    this.deletingId.set(null);
  }

  protected confirmDelete(category: Category): void {
    if (this.busy()) return;
    this.run(this.api.remove(category.id), () => {
      this.categories.update((list) => list.filter((c) => c.id !== category.id));
      this.deletingId.set(null);
    }, 'Could not delete the category.', () => this.deletingId.set(null));
  }

  /** Runs one request with the shared busy flag and error banner. */
  private run<T>(request: Observable<T>, onSuccess: (value: T) => void, fallback: string, onError?: () => void): void {
    this.busy.set(true);
    this.actionError.set(null);
    request.subscribe({
      next: (value) => {
        onSuccess(value);
        this.busy.set(false);
      },
      error: (err: unknown) => {
        this.actionError.set(describeError(err, fallback));
        onError?.();
        this.busy.set(false);
      },
    });
  }
}
