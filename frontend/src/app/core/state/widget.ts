import { signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { describeError } from '../http/api-error';

/**
 * The loading / data / error state of one piece of a page, so a slow or failing report
 * does not blank the others. Loading again cancels the request that is still running.
 */
export class Widget<T> {
  readonly data = signal<T | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  private subscription: Subscription | undefined;

  load(source: Observable<T>, fallback: string): void {
    this.subscription?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.subscription = source.subscribe({
      next: (value) => {
        this.data.set(value);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.data.set(null);
        this.error.set(describeError(err, fallback));
        this.loading.set(false);
      },
    });
  }

  cancel(): void {
    this.subscription?.unsubscribe();
  }
}
