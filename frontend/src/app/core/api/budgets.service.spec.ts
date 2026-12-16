import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BudgetsService } from './budgets.service';

describe('BudgetsService', () => {
  let service: BudgetsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BudgetsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('asks for the first day of the month', () => {
    service.overview('2026-11').subscribe();
    const req = http.expectOne((r) => r.url === '/api/budgets');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('month')).toBe('2026-11-01');
    req.flush({});
  });

  it('creates a budget with the category, limit and starting month', () => {
    const input = { categoryId: 'c1', monthlyLimit: 500, effectiveMonth: '2026-11-01' };
    service.create(input).subscribe();
    const req = http.expectOne('/api/budgets');
    expect([req.request.method, req.request.body]).toEqual(['POST', input]);
    req.flush({});
  });

  it('changes a limit with PUT', () => {
    service.update('b1', 750).subscribe();
    const req = http.expectOne('/api/budgets/b1');
    expect([req.request.method, req.request.body]).toEqual(['PUT', { monthlyLimit: 750 }]);
    req.flush({});
  });
});
