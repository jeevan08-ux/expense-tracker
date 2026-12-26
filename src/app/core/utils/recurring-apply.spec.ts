import { MAX_BACKFILL } from './recurrence';
import { applyRecurring } from './recurring-apply';
import { RecurringRule } from '../models/recurring.model';

const rule = (over: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'r1', kind: 'expense', title: 'Rent', amount: 12000, category: 'Rent', frequency: 'monthly',
  startDate: '2026-10-15', paused: false, createdAt: 1, ...over,
});

const ids = () => { let n = 0; return () => 'id' + ++n; };

describe('applyRecurring', () => {
  it('creates an expense for every due date and moves the rule forward', () => {
    const r = applyRecurring([rule()], '2026-12-20', ids(), 1000);
    expect(r.created).toBe(3);
    expect(r.expenses.map(e => e.date)).toEqual(['2026-10-15', '2026-11-15', '2026-12-15']);
    expect(r.expenses[0]).toEqual({
      id: 'id1', title: 'Rent', amount: 12000, category: 'Rent', date: '2026-10-15', createdAt: 1000, recurringId: 'r1',
    });
    expect(r.rules[0].lastGenerated).toBe('2026-12-15');
    expect(r.incomes).toEqual([]);
  });

  it('creates income entries for income rules', () => {
    const r = applyRecurring([rule({ kind: 'income', title: 'Salary', amount: 40000, category: 'Other' })], '2026-11-20', ids(), 5);
    expect(r.incomes.map(i => [i.source, i.amount, i.date, i.recurringId])).toEqual([
      ['Salary', 40000, '2026-10-15', 'r1'], ['Salary', 40000, '2026-11-15', 'r1']]);
    expect(r.expenses).toEqual([]);
  });

  it('creates nothing the second time', () => {
    const first = applyRecurring([rule()], '2026-12-20', ids());
    const second = applyRecurring(first.rules, '2026-12-20', ids());
    expect(second.created).toBe(0);
    expect(second.rules).toEqual(first.rules);
  });

  it('creates only the new occurrences later on', () => {
    const first = applyRecurring([rule()], '2026-12-20', ids());
    const later = applyRecurring(first.rules, '2027-02-20', ids());
    expect(later.expenses.map(e => e.date)).toEqual(['2027-01-15', '2027-02-15']);
  });

  it('skips paused rules and leaves them unchanged', () => {
    const paused = rule({ paused: true });
    const r = applyRecurring([paused], '2026-12-20', ids());
    expect(r.created).toBe(0);
    expect(r.rules[0]).toBe(paused);
  });

  it('leaves rules with nothing due unchanged', () => {
    const future = rule({ startDate: '2027-01-01' });
    const r = applyRecurring([future], '2026-12-20', ids());
    expect(r.created).toBe(0);
    expect(r.rules[0]).toBe(future);
  });

  it('stops at the end date', () => {
    const r = applyRecurring([rule({ endDate: '2026-11-30' })], '2027-06-01', ids());
    expect(r.expenses.map(e => e.date)).toEqual(['2026-10-15', '2026-11-15']);
  });

  it('creates only the latest entries when far too many are due', () => {
    const r = applyRecurring([rule({ frequency: 'weekly', startDate: '2010-01-04' })], '2026-12-20', ids());
    expect(r.expenses.length).toBe(MAX_BACKFILL);
    expect(r.rules[0].lastGenerated).toBe(r.expenses[MAX_BACKFILL - 1].date);
    expect(r.expenses[MAX_BACKFILL - 1].date <= '2026-12-20').toBe(true);
  });

  it('handles several rules, gives each entry a unique id, and does not change its input', () => {
    const input = [rule(), rule({ id: 'r2', kind: 'income', title: 'Salary', category: 'Other', startDate: '2026-12-01' })];
    const r = applyRecurring(input, '2026-12-20', ids(), 100);
    expect(r.expenses.length).toBe(3);
    expect(r.incomes.length).toBe(1);
    const all = [...r.expenses, ...r.incomes];
    expect(new Set(all.map(x => x.id)).size).toBe(4);
    expect(all.map(x => x.createdAt)).toEqual([100, 101, 102, 103]);
    expect(input[0].lastGenerated).toBeUndefined();
  });
});