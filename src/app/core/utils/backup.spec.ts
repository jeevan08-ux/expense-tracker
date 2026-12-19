import { MAX_RECORDS, backupFileName, createBackup, parseBackup } from './backup';
import { Expense } from '../models/expense.model';
import { Income } from '../models/income.model';

const goodExpense = { id: 'e1', title: 'Lunch', amount: 100, category: 'Food', date: '2026-12-01', createdAt: 1 };
const goodIncome = { id: 'i1', source: 'Salary', amount: 1000, date: '2026-12-01', createdAt: 1 };

const file = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    app: 'ExpenseIQ', version: 1, exportedAt: '2026-12-19T00:00:00.000Z',
    expenses: [goodExpense], incomes: [goodIncome], budgets: { Food: 2500 }, ...over,
  });

describe('backup', () => {
  it('round-trips a backup unchanged', () => {
    const backup = createBackup(
      [goodExpense as Expense], [goodIncome as Income], { Food: 2500 }, new Date('2026-12-19T00:00:00.000Z'));
    const r = parseBackup(JSON.stringify(backup));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual(backup);
  });

  it('rejects text that is not JSON', () => {
    const r = parseBackup('not json');
    expect(r.ok).toBe(false);
  });

  it('rejects files from another app', () => {
    expect(parseBackup(file({ app: 'Other' })).ok).toBe(false);
    expect(parseBackup('[]').ok).toBe(false);
  });

  it('rejects an unsupported version', () => {
    const r = parseBackup(file({ version: 2 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain('version');
  });

  it('reports each problem with its row number', () => {
    const r = parseBackup(file({
      expenses: [
        { ...goodExpense, amount: -5 },
        { ...goodExpense, id: 'e2', category: 'Pets' },
        { ...goodExpense, id: 'e3', date: '2026-02-31' },
      ],
    }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.length).toBe(3);
      expect(r.errors[0]).toContain('Expense #1');
      expect(r.errors[0]).toContain('amount');
      expect(r.errors[1]).toContain('category');
      expect(r.errors[2]).toContain('date');
    }
  });

  it('rejects duplicate ids', () => {
    const r = parseBackup(file({ expenses: [goodExpense, goodExpense] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain('duplicate');
  });

  it('drops unknown fields instead of passing them through', () => {
    const r = parseBackup(file({ expenses: [{ ...goodExpense, evil: 'x' }] }));
    expect(r.ok).toBe(true);
    if (r.ok) expect('evil' in r.data.expenses[0]).toBe(false);
  });

  it('accepts records without the optional fields', () => {
    const r = parseBackup(file({
      expenses: [{ id: 'e9', title: 'Tea', amount: 5, category: 'Food', date: '2026-12-01' }],
    }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.expenses[0].createdAt).toBe(0);
      expect(r.data.expenses[0].note).toBeUndefined();
    }
  });

  it('rejects files with too many records', () => {
    const many = Array.from({ length: MAX_RECORDS + 1 }, (_, i) => ({ ...goodExpense, id: 'x' + i }));
    const r = parseBackup(file({ expenses: many }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain('Too many');
  });

  it('caps the error list and counts the rest', () => {
    const bad = Array.from({ length: 15 }, (_, i) => ({ ...goodExpense, id: 'b' + i, amount: 0 }));
    const r = parseBackup(file({ expenses: bad }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.length).toBe(11);
      expect(r.errors[10]).toContain('5 more');
    }
  });

  it('validates incomes', () => {
    const r = parseBackup(file({ incomes: [{ ...goodIncome, source: '   ' }] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain('Income #1');
  });

  it('validates budgets', () => {
    expect(parseBackup(file({ budgets: { Pets: 100 } })).ok).toBe(false);
    expect(parseBackup(file({ budgets: { Food: 0 } })).ok).toBe(false);
  });

  it('builds a dated file name', () => {
    expect(backupFileName(new Date(2026, 11, 19))).toBe('expenseiq-backup-2026-12-19.json');
  });
});