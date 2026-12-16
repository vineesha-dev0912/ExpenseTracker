import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BudgetInput, BudgetOverview } from '../models/budget.models';

@Injectable({ providedIn: 'root' })
export class BudgetsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/budgets`;

  /** Budgets in force for a month ("yyyy-MM") against actual spend. */
  overview(month: string): Observable<BudgetOverview> {
    return this.http.get<BudgetOverview>(this.url, { params: new HttpParams().set('month', `${month}-01`) });
  }

  create(input: BudgetInput): Observable<unknown> {
    return this.http.post(this.url, input);
  }

  update(id: string, monthlyLimit: number): Observable<unknown> {
    return this.http.put(`${this.url}/${id}`, { monthlyLimit });
  }
}
