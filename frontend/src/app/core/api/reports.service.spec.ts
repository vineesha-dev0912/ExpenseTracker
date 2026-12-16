import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  let service: ReportsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ReportsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('summary asks for the first day of the month', () => {
    service.summary('2026-12').subscribe();
    const req = http.expectOne((r) => r.url === '/api/reports/summary');
    expect(req.request.params.get('month')).toBe('2026-12-01');
    req.flush({});
  });

  it('category breakdown sends the date range', () => {
    service.categoryBreakdown('2026-10-01', '2026-12-16').subscribe();
    const req = http.expectOne((r) => r.url === '/api/reports/category-breakdown');
    expect(req.request.params.keys().sort()).toEqual(['from', 'to']);
    expect([req.request.params.get('from'), req.request.params.get('to')]).toEqual(['2026-10-01', '2026-12-16']);
    req.flush({});
  });

  it('top categories sends the range and a limit of 5 by default', () => {
    service.topCategories('2026-12-01', '2026-12-31').subscribe();
    const req = http.expectOne((r) => r.url === '/api/reports/top-categories');
    expect(req.request.params.get('limit')).toBe('5');
    req.flush({});

    service.topCategories('2026-12-01', '2026-12-31', 3).subscribe();
    expect(http.expectOne((r) => r.url === '/api/reports/top-categories').request.params.get('limit')).toBe('3');
  });

  it('trend sends the number of months', () => {
    service.trend(12).subscribe();
    const req = http.expectOne((r) => r.url === '/api/reports/trend');
    expect(req.request.params.get('months')).toBe('12');
    req.flush([]);
  });
});
