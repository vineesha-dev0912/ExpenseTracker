import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Expense, ExpenseInput, ExpenseQuery, PagedResult } from '../models/expense.models';

@Injectable({ providedIn: 'root' })
export class ExpensesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/expenses`;

  list(query: ExpenseQuery = {}): Observable<PagedResult<Expense>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      // Leave out empty filters so the URL only carries what the user chose.
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.http.get<PagedResult<Expense>>(this.url, { params });
  }

  get(id: string): Observable<Expense> {
    return this.http.get<Expense>(`${this.url}/${id}`);
  }

  create(input: ExpenseInput): Observable<Expense> {
    return this.http.post<Expense>(this.url, input);
  }

  update(id: string, input: ExpenseInput): Observable<Expense> {
    return this.http.put<Expense>(`${this.url}/${id}`, input);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
