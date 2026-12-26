export interface Income {
  id: string;
  source: string;
  amount: number;
  date: string;
  note?: string;
  createdAt: number;
  recurringId?: string;
}

export type NewIncome = Omit<Income, 'id' | 'createdAt'>;