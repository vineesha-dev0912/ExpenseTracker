export const PAYMENT_METHODS = ['Cash', 'Card', 'Upi', 'BankTransfer', 'Other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Text shown for each payment method. */
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  Cash: 'Cash',
  Card: 'Card',
  Upi: 'UPI',
  BankTransfer: 'Bank transfer',
  Other: 'Other',
};

export interface Expense {
  id: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  /** yyyy-MM-dd */
  date: string;
  paymentMethod: PaymentMethod;
  note: string | null;
  createdAt: string;
}

/** Body for creating and updating an expense. */
export interface ExpenseInput {
  categoryId: string;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  note: string | null;
}

export interface ExpenseQuery {
  page?: number;
  pageSize?: number;
  categoryId?: string;
  /** yyyy-MM-dd */
  from?: string;
  to?: string;
  paymentMethod?: PaymentMethod;
  search?: string;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
