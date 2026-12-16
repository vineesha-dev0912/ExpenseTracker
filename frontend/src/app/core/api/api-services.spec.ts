import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CategoriesService } from './categories.service';
import { ExpensesService } from './expenses.service';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CategoriesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists', () => {
    service.list().subscribe();
    const req = http.expectOne('/api/categories');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('creates with the name in the body', () => {
    service.create('Pets').subscribe();
    const req = http.expectOne('/api/categories');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Pets' });
    req.flush({});
  });

  it('renames by id', () => {
    service.update('c1', 'Animals').subscribe();
    const req = http.expectOne('/api/categories/c1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ name: 'Animals' });
    req.flush({});
  });

  it('deletes by id', () => {
    service.remove('c1').subscribe();
    const req = http.expectOne('/api/categories/c1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});

describe('ExpensesService', () => {
  let service: ExpensesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ExpensesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists with only the filters that are set', () => {
    service.list({ page: 2, pageSize: 20, categoryId: 'c1', from: '2026-12-01', paymentMethod: 'Upi', search: 'coffee' }).subscribe();

    const req = http.expectOne((r) => r.url === '/api/expenses');
    expect(req.request.params.keys().sort()).toEqual(['categoryId', 'from', 'page', 'pageSize', 'paymentMethod', 'search']);
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('paymentMethod')).toBe('Upi');
    expect(req.request.params.has('to')).toBe(false);
    req.flush({});
  });

  it('leaves out empty and undefined filters', () => {
    service.list({ page: 1, search: '', from: undefined, categoryId: '' }).subscribe();

    const req = http.expectOne((r) => r.url === '/api/expenses');
    expect(req.request.params.keys()).toEqual(['page']);
    req.flush({});
  });

  it('lists with no query at all', () => {
    service.list().subscribe();
    expect(http.expectOne((r) => r.url === '/api/expenses').request.params.keys()).toEqual([]);
  });

  it('gets, creates, updates and deletes', () => {
    const input = { categoryId: 'c1', amount: 12.5, date: '2026-12-01', paymentMethod: 'Card' as const, note: null };

    service.get('e1').subscribe();
    expect(http.expectOne('/api/expenses/e1').request.method).toBe('GET');

    service.create(input).subscribe();
    const post = http.expectOne('/api/expenses');
    expect([post.request.method, post.request.body]).toEqual(['POST', input]);

    service.update('e1', input).subscribe();
    const put = http.match('/api/expenses/e1').find((r) => r.request.method === 'PUT')!;
    expect(put.request.body).toEqual(input);

    service.remove('e1').subscribe();
    expect(http.match('/api/expenses/e1').some((r) => r.request.method === 'DELETE')).toBe(true);
  });
});
