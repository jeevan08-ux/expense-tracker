import { CATEGORIES, Category, Expense } from '../models/expense.model';
import { Income } from '../models/income.model';
import { ColumnMapping, DateOrder, guessCategory, parseAmount, parseDate } from './csv-import';

export type SignMode = 'negative-expense' | 'positive-expense' | 'all-expense';

export interface ImportOptions {
  mapping: ColumnMapping;
  dateOrder: DateOrder;
  signMode: SignMode;
}

export interface ImportItem {
  row: number;           
  kind: 'expense' | 'income';
  date: string;           
  amount: number;       
  text: string;       
  category: Category;   
  note?: string;
}

export interface RowProblem { row: number; message: string; }
export interface ConversionResult { items: ImportItem[]; problems: RowProblem[]; }

const MAX_TITLE = 60;
const MAX_NOTE = 300;

export function validateMapping(m: ColumnMapping): string[] {
  const errors: string[] = [];
  if (m.date < 0) errors.push('Choose the date column.');
  if (m.amount < 0 && m.debit < 0 && m.credit < 0) {
    errors.push('Choose an amount column, or debit and credit columns.');
  }
  return errors;
}

export function suggestSignMode(rows: string[][], mapping: ColumnMapping): SignMode {
  if (mapping.amount < 0) return 'negative-expense';
  const hasNegative = rows.some(r => {
    const n = parseAmount(r[mapping.amount] ?? '');
    return n !== null && n < 0;
  });
  return hasNegative ? 'negative-expense' : 'positive-expense';
}

type Money = { kind: 'expense' | 'income'; amount: number } | { error: string };

function readMoney(cell: (i: number) => string, mapping: ColumnMapping, signMode: SignMode): Money {
  if (mapping.debit >= 0 || mapping.credit >= 0) {
    const debitText = cell(mapping.debit);
    const creditText = cell(mapping.credit);
    const debit = debitText ? parseAmount(debitText) : null;
    const credit = creditText ? parseAmount(creditText) : null;
    if (debitText && debit === null) return { error: `Invalid debit "${debitText}"` };
    if (creditText && credit === null) return { error: `Invalid credit "${creditText}"` };

    const out = debit ? Math.abs(debit) : 0;
    const into = credit ? Math.abs(credit) : 0;
    if (out > 0 && into > 0) return { error: 'Has both a debit and a credit amount' };
    if (out > 0) return { kind: 'expense', amount: out };
    if (into > 0) return { kind: 'income', amount: into };
    return { error: 'Missing amount' };
  }

  const text = cell(mapping.amount);
  if (!text) return { error: 'Missing amount' };
  const value = parseAmount(text);
  if (value === null) return { error: `Invalid amount "${text}"` };
  if (value === 0) return { error: 'Amount is zero' };

  const amount = Math.abs(value);
  if (signMode === 'all-expense') return { kind: 'expense', amount };
  const isExpense = signMode === 'negative-expense' ? value < 0 : value > 0;
  return { kind: isExpense ? 'expense' : 'income', amount };
}

export function convertRows(rows: string[][], options: ImportOptions): ConversionResult {
  const { mapping, dateOrder, signMode } = options;
  const items: ImportItem[] = [];
  const problems: RowProblem[] = [];

  rows.forEach((r, index) => {
    const row = index + 1;
    const cell = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');

    const dateText = cell(mapping.date);
    const date = parseDate(dateText, dateOrder);
    if (!date) {
      problems.push({ row, message: dateText ? `Invalid date "${dateText}"` : 'Missing date' });
      return;
    }

    const money = readMoney(cell, mapping, signMode);
    if ('error' in money) {
      problems.push({ row, message: money.error });
      return;
    }

    const described = cell(mapping.description).replace(/\s+/g, ' ');
    const text = described || (money.kind === 'expense' ? 'Imported expense' : 'Imported income');
    const fromColumn = CATEGORIES.find(c => c.toLowerCase() === cell(mapping.category).toLowerCase());

    const item: ImportItem = {
      row,
      kind: money.kind,
      date,
      amount: money.amount,
      text: text.slice(0, MAX_TITLE).trim(),
      category: fromColumn ?? guessCategory(text),
    };
    if (text.length > MAX_TITLE) item.note = text.slice(0, MAX_NOTE);
    items.push(item);
  });

  return { items, problems };
}


const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const keyOf = (kind: string, date: string, amount: number, text: string) =>
  `${kind}|${date}|${amount.toFixed(2)}|${normalize(text)}`;


export function splitDuplicates(
  items: ImportItem[], existingExpenses: Expense[], existingIncomes: Income[],
): { fresh: ImportItem[]; duplicates: ImportItem[] } {
  const available = new Map<string, number>();
  const add = (key: string) => available.set(key, (available.get(key) ?? 0) + 1);
  existingExpenses.forEach(e => add(keyOf('expense', e.date, e.amount, e.title)));
  existingIncomes.forEach(i => add(keyOf('income', i.date, i.amount, i.source)));

  const fresh: ImportItem[] = [];
  const duplicates: ImportItem[] = [];
  for (const item of items) {
    const key = keyOf(item.kind, item.date, item.amount, item.text);
    const left = available.get(key) ?? 0;
    if (left > 0) {
      available.set(key, left - 1);
      duplicates.push(item);
    } else {
      fresh.push(item);
    }
  }
  return { fresh, duplicates };
}


export function toRecords(
  items: ImportItem[],
  makeId: () => string = () => crypto.randomUUID(),
  now: number = Date.now(),
): { expenses: Expense[]; incomes: Income[] } {
  const expenses: Expense[] = [];
  const incomes: Income[] = [];

  items.forEach((it, i) => {
    const createdAt = now + i;
    if (it.kind === 'expense') {
      const e: Expense = { id: makeId(), title: it.text, amount: it.amount, category: it.category, date: it.date, createdAt };
      if (it.note) e.note = it.note;
      expenses.push(e);
    } else {
      const inc: Income = { id: makeId(), source: it.text, amount: it.amount, date: it.date, createdAt };
      if (it.note) inc.note = it.note;
      incomes.push(inc);
    }
  });
  return { expenses, incomes };
}

export interface ItemSummary {
  expenses: number;
  incomes: number;
  expenseTotal: number;
  incomeTotal: number;
  from: string;
  to: string;
}

export function summarizeItems(items: ImportItem[]): ItemSummary {
  const dates = items.map(i => i.date).sort();
  const sum = (kind: 'expense' | 'income') =>
    Math.round(items.filter(i => i.kind === kind).reduce((s, i) => s + i.amount, 0) * 100) / 100;
  return {
    expenses: items.filter(i => i.kind === 'expense').length,
    incomes: items.filter(i => i.kind === 'income').length,
    expenseTotal: sum('expense'),
    incomeTotal: sum('income'),
    from: dates[0] ?? '',
    to: dates[dates.length - 1] ?? '',
  };
}