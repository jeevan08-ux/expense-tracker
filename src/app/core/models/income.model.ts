export interface Income {
  id: string;
  source: string;
  amount: number;
  date: string;
  note?: string;
  createdAt: number;
}

export type NewIncome = Omit<Income, 'id' | 'createdAt'>;