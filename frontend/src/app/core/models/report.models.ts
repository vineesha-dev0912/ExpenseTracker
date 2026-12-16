export interface Summary {
  /** First day (yyyy-MM-dd) of the month reported on. */
  month: string;
  totalSpend: number;
  expenseCount: number;
  previousMonthTotal: number;
  /** Change against the previous month, in percent. Null when last month had no spending. */
  changePercent: number | null;
}

export interface CategoryTotal {
  categoryId: string;
  categoryName: string;
  total: number;
  count: number;
  /** Share of the period's total spend, in percent. */
  percent: number;
}

export interface CategoryBreakdown {
  from: string;
  to: string;
  totalSpend: number;
  items: CategoryTotal[];
}

export interface MonthTotal {
  /** yyyy-MM */
  month: string;
  total: number;
  count: number;
}
