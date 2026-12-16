import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CategoryBreakdown, MonthTotal, Summary } from '../models/report.models';

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/reports`;

  /** Total for a month ("yyyy-MM") compared with the month before. */
  summary(month: string): Observable<Summary> {
    return this.http.get<Summary>(`${this.url}/summary`, { params: new HttpParams().set('month', `${month}-01`) });
  }

  /** Spend per category between two yyyy-MM-dd dates, both included. */
  categoryBreakdown(from: string, to: string): Observable<CategoryBreakdown> {
    return this.http.get<CategoryBreakdown>(`${this.url}/category-breakdown`, { params: range(from, to) });
  }

  /** The categories with the highest spend in the period. */
  topCategories(from: string, to: string, limit = 5): Observable<CategoryBreakdown> {
    return this.http.get<CategoryBreakdown>(`${this.url}/top-categories`, { params: range(from, to).set('limit', limit) });
  }

  /** Monthly totals for the last N months, oldest first. */
  trend(months: number): Observable<MonthTotal[]> {
    return this.http.get<MonthTotal[]>(`${this.url}/trend`, { params: new HttpParams().set('months', months) });
  }
}

const range = (from: string, to: string) => new HttpParams().set('from', from).set('to', to);
