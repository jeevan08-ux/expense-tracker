export const CATEGORIES = ['Food', 'Travel', 'Rent', 'Shopping', 'Bills', 'Other'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Expense {
  id: string;
  title: string;
  amount: number;
  category: Category;
  date: string;
  note?: string;
  createdAt: number;
  recurringId?: string;
}

export type NewExpense = Omit<Expense, 'id' | 'createdAt'>;

export type Budgets = Partial<Record<Category, number>>;