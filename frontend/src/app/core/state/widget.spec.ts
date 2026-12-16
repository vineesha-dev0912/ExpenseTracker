import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { Widget } from './widget';

describe('Widget', () => {
  it('starts loading with no data and no error', () => {
    const w = new Widget<number>();
    expect([w.loading(), w.data(), w.error()]).toEqual([true, null, null]);
  });

  it('shows the data when the request succeeds', () => {
    const w = new Widget<number>();
    w.load(of(42), 'failed');
    expect([w.loading(), w.data(), w.error()]).toEqual([false, 42, null]);
  });

  it('shows a readable message and clears the data when it fails', () => {
    const w = new Widget<number>();
    w.load(of(1), 'failed');
    w.load(throwError(() => new HttpErrorResponse({ status: 0 })), 'failed');
    expect(w.loading()).toBe(false);
    expect(w.data()).toBeNull();
    expect(w.error()).toMatch(/cannot reach the server/i);
  });

  it('uses the fallback message for other errors', () => {
    const w = new Widget<number>();
    w.load(throwError(() => new Error('boom')), 'Could not load it.');
    expect(w.error()).toBe('Could not load it.');
  });

  it('loading again clears the old error and shows loading until the new answer arrives', () => {
    const w = new Widget<number>();
    w.load(throwError(() => new Error('x')), 'failed');
    const next = new Subject<number>();
    w.load(next, 'failed');
    expect([w.loading(), w.error()]).toEqual([true, null]);
    next.next(7);
    expect([w.loading(), w.data()]).toEqual([false, 7]);
  });

  it('ignores a slow old request that answers after a newer one was started', () => {
    const w = new Widget<string>();
    const first = new Subject<string>();
    const second = new Subject<string>();
    w.load(first, 'failed');
    w.load(second, 'failed');

    second.next('new');
    first.next('old');                // would overwrite the new data if it were not cancelled

    expect(w.data()).toBe('new');
    expect(first.observed).toBe(false);
  });

  it('cancel stops listening', () => {
    const w = new Widget<number>();
    const source = new Subject<number>();
    w.load(source, 'failed');
    w.cancel();
    expect(source.observed).toBe(false);
  });
});
