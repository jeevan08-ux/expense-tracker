import { Expense } from '../models/expense.model';

export interface MonthComparison {
  current: number;      
  previous: number;     
  delta: number | null; 
  day: number;         
}

export function compareWithLastMonth(expenses: Expense[], today: Date): MonthComparison {
  const y = today.getFullYear();
  const m = today.getMonth();
  const day = today.getDate();

  const prevMonthStart = new Date(y, m - 1, 1);
  const prevMonthLength = new Date(y, m, 0).getDate();
  const prevCutoff = Math.min(day, prevMonthLength); 

  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const curKey = key(new Date(y, m, 1));
  const prevKey = key(prevMonthStart);

  let current = 0;
  let previous = 0;
  for (const e of expenses) {
    const d = Number(e.date.slice(8, 10));
    if (e.date.startsWith(curKey) && d <= day) current += e.amount;
    else if (e.date.startsWith(prevKey) && d <= prevCutoff) previous += e.amount;
  }

  const delta = previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
  return { current, previous, delta, day };
}