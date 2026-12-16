export type BudgetStatus = 'Ok' | 'Warning' | 'Over';

/** One budget compared with the actual spend in the viewed month. */
export interface BudgetProgress {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  monthlyLimit: number;
  /** First day (yyyy-MM-dd) of the month this limit started from. */
  effectiveMonth: string;
  spent: number;
  /** Limit minus spent; negative when over budget. */
  remaining: number;
  percentUsed: number;
  status: BudgetStatus;
}

export interface BudgetOverview {
  /** First day (yyyy-MM-dd) of the month shown. */
  month: string;
  totalLimit: number;
  totalSpent: number;
  items: BudgetProgress[];
}

export interface BudgetInput {
  categoryId: string;
  monthlyLimit: number;
  /** Any day in the first month the limit applies to. */
  effectiveMonth: string;
}
