import { Expense } from '../models/expense.model';
import { Income } from '../models/income.model';
import { RecurringRule } from '../models/recurring.model';
import { MAX_BACKFILL, dueDates } from './recurrence';

export interface ApplyResult {
  expenses: Expense[];
  incomes: Income[];
  rules: RecurringRule[]; 
  created: number;
}


export function applyRecurring(
  rules: RecurringRule[],
  today: string,
  makeId: () => string = () => crypto.randomUUID(),
  now: number = Date.now(),
): ApplyResult {
  const expenses: Expense[] = [];
  const incomes: Income[] = [];
  let count = 0;

  const updated = rules.map(rule => {
    if (rule.paused) return rule;
    const dates = dueDates(rule, today).slice(-MAX_BACKFILL);
    if (dates.length === 0) return rule;

    for (const date of dates) {
      const createdAt = now + count++;
      if (rule.kind === 'expense') {
        expenses.push({
          id: makeId(), title: rule.title, amount: rule.amount, category: rule.category,
          date, createdAt, recurringId: rule.id,
        });
      } else {
        incomes.push({
          id: makeId(), source: rule.title, amount: rule.amount, date, createdAt, recurringId: rule.id,
        });
      }
    }
    return { ...rule, lastGenerated: dates[dates.length - 1] };
  });

  return { expenses, incomes, rules: updated, created: count };
}