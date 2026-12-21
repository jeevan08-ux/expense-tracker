import { detectDateOrder, suggestMapping } from './csv-import';
import { parseCsv } from './csv';
import {
  ImportItem, ImportOptions, convertRows, splitDuplicates, suggestSignMode, summarizeItems, toRecords, validateMapping,
} from './csv-convert';
import { Expense } from '../models/expense.model';
import { Income } from '../models/income.model';

const simple = { date: 0, description: 1, amount: 2, debit: -1, credit: -1, category: -1 };
const split = { date: 0, description: 1, amount: -1, debit: 2, credit: 3, category: -1 };

const run = (rows: string[][], over: Partial<ImportOptions> = {}) =>
  convertRows(rows, { mapping: simple, dateOrder: 'dmy', signMode: 'negative-expense', ...over });

const item = (over: Partial<ImportItem> = {}): ImportItem =>
  ({ row: 1, kind: 'expense', date: '2026-12-01', amount: 100, text: 'Coffee', category: 'Food', ...over });

const expense = (over: Partial<Expense> = {}): Expense =>
  ({ id: 'e1', title: 'Coffee', amount: 100, category: 'Food', date: '2026-12-01', createdAt: 1, ...over });

const income = (over: Partial<Income> = {}): Income =>
  ({ id: 'i1', source: 'Salary', amount: 40000, date: '2026-12-01', createdAt: 1, ...over });

describe('convertRows with a single amount column', () => {
  it('reads negatives as expenses and positives as income', () => {
    const r = run([['2026-12-01', 'Swiggy order', '-120'], ['2026-12-02', 'Salary', '40000']]);
    expect(r.problems).toEqual([]);
    expect(r.items).toEqual([
      { row: 1, kind: 'expense', date: '2026-12-01', amount: 120, text: 'Swiggy order', category: 'Food' },
      { row: 2, kind: 'income', date: '2026-12-02', amount: 40000, text: 'Salary', category: 'Other' },
    ]);
  });

  it('reads positives as expenses in positive-expense mode', () => {
    const r = run([['2026-12-01', 'Lunch', '120'], ['2026-12-02', 'Refund', '-50']], { signMode: 'positive-expense' });
    expect(r.items.map(i => i.kind)).toEqual(['expense', 'income']);
  });

  it('treats every row as an expense in all-expense mode', () => {
    const r = run([['2026-12-01', 'Lunch', '120'], ['2026-12-02', 'Refund', '-50']], { signMode: 'all-expense' });
    expect(r.items.map(i => [i.kind, i.amount])).toEqual([['expense', 120], ['expense', 50]]);
  });

  it('applies the chosen date order', () => {
    const rows = [['03/04/2026', 'Tea', '-20']];
    expect(run(rows, { dateOrder: 'dmy' }).items[0].date).toBe('2026-04-03');
    expect(run(rows, { dateOrder: 'mdy' }).items[0].date).toBe('2026-03-04');
  });
});

describe('convertRows with debit and credit columns', () => {
  const go = (rows: string[][]) => convertRows(rows, { mapping: split, dateOrder: 'dmy', signMode: 'negative-expense' });

  it('reads debit as expense and credit as income', () => {
    const r = go([['2026-12-01', 'Rent', '12000', ''], ['2026-12-02', 'Salary', '', '40,000.00']]);
    expect(r.items.map(i => [i.kind, i.amount])).toEqual([['expense', 12000], ['income', 40000]]);
  });

  it('flags rows with both amounts or neither', () => {
    const r = go([['2026-12-01', 'Odd', '10', '20'], ['2026-12-02', 'Opening balance', '', ''], ['2026-12-03', 'Zero', '0.00', '']]);
    expect(r.items).toEqual([]);
    expect(r.problems).toEqual([
      { row: 1, message: 'Has both a debit and a credit amount' },
      { row: 2, message: 'Missing amount' },
      { row: 3, message: 'Missing amount' },
    ]);
  });

  it('flags an unreadable debit', () => {
    expect(go([['2026-12-01', 'X', 'abc', '']]).problems[0].message).toBe('Invalid debit "abc"');
  });
});

describe('convertRows problems and details', () => {
  it('reports bad dates and amounts with row numbers and keeps the good rows', () => {
    const r = run([
      ['2026-12-01', 'Good', '-10'],
      ['abc', 'Bad date', '-10'],
      ['', 'No date', '-10'],
      ['2026-12-04', 'Bad amount', 'xx'],
      ['2026-12-05', 'No amount', ''],
      ['2026-12-06', 'Zero', '0'],
    ]);
    expect(r.items.length).toBe(1);
    expect(r.problems).toEqual([
      { row: 2, message: 'Invalid date "abc"' },
      { row: 3, message: 'Missing date' },
      { row: 4, message: 'Invalid amount "xx"' },
      { row: 5, message: 'Missing amount' },
      { row: 6, message: 'Amount is zero' },
    ]);
  });

  it('shortens long descriptions and keeps the full text in the note', () => {
    const long = 'UPI/SWIGGY/123456789/Order for dinner at home with friends and family tonight, thanks';
    const [it] = run([['2026-12-01', long, '-10']]).items;
    expect(it.text.length).toBe(60);
    expect(it.note).toBe(long);
    expect(it.category).toBe('Food');
  });

  it('collapses extra spaces and falls back when the description is empty', () => {
    const r = run([['2026-12-01', '  Big    lunch ', '-10'], ['2026-12-02', '', '-5'], ['2026-12-03', '', '5']]);
    expect(r.items.map(i => i.text)).toEqual(['Big lunch', 'Imported expense', 'Imported income']);
    expect(r.items[0].note).toBeUndefined();
  });

  it('uses a valid category column and guesses when it is unknown', () => {
    const mapping = { ...simple, category: 3 };
    const r = convertRows(
      [['2026-12-01', 'Thing', '-10', 'shopping'], ['2026-12-02', 'Uber ride', '-10', 'Cabs']],
      { mapping, dateOrder: 'dmy', signMode: 'negative-expense' });
    expect(r.items.map(i => i.category)).toEqual(['Shopping', 'Travel']);
  });

  it('copes with rows that are shorter than the header', () => {
    const r = run([['2026-12-01', 'Short row']]);
    expect(r.problems).toEqual([{ row: 1, message: 'Missing amount' }]);
  });
});

describe('mapping helpers', () => {
  it('validates the mapping', () => {
    expect(validateMapping(simple)).toEqual([]);
    expect(validateMapping(split)).toEqual([]);
    expect(validateMapping({ ...simple, date: -1 })).toEqual(['Choose the date column.']);
    expect(validateMapping({ ...simple, amount: -1 })).toEqual(['Choose an amount column, or debit and credit columns.']);
    expect(validateMapping({ date: -1, description: -1, amount: -1, debit: -1, credit: -1, category: -1 }).length).toBe(2);
  });

  it('suggests the sign mode from the data', () => {
    expect(suggestSignMode([['d', 't', '-5'], ['d', 't', '10']], simple)).toBe('negative-expense');
    expect(suggestSignMode([['d', 't', '5'], ['d', 't', '10']], simple)).toBe('positive-expense');
    expect(suggestSignMode([['d', 't', '5']], split)).toBe('negative-expense'); 
  });
});

describe('splitDuplicates', () => {
  it('skips items that already exist, ignoring case and extra spaces', () => {
    const r = splitDuplicates(
      [item({ text: '  COFFEE ' }), item({ amount: 101 })], [expense()], []);
    expect(r.duplicates.length).toBe(1);
    expect(r.fresh.map(i => i.amount)).toEqual([101]);
  });

  it('matches by count so identical rows in a file are not all dropped', () => {
    const twoCoffees = [item({ row: 1 }), item({ row: 2 })];
    expect(splitDuplicates(twoCoffees, [expense()], []).fresh.length).toBe(1);
    expect(splitDuplicates(twoCoffees, [expense(), expense({ id: 'e2' })], []).fresh.length).toBe(0);
    expect(splitDuplicates(twoCoffees, [], []).fresh.length).toBe(2);
  });

  it('compares income against income and expenses against expenses', () => {
    const r = splitDuplicates(
      [item({ kind: 'income', text: 'Salary', amount: 40000 })], [expense({ title: 'Salary', amount: 40000 })], [income()]);
    expect(r.duplicates.length).toBe(1);
    expect(splitDuplicates([item({ kind: 'income', text: 'Coffee' })], [expense()], []).fresh.length).toBe(1);
  });
});

describe('toRecords and summarizeItems', () => {
  it('builds expense and income records', () => {
    let n = 0;
    const r = toRecords(
      [item({ note: 'full text' }), item({ kind: 'income', text: 'Salary', amount: 500 })], () => 'id' + ++n, 1000);
    expect(r.expenses).toEqual([
      { id: 'id1', title: 'Coffee', amount: 100, category: 'Food', date: '2026-12-01', createdAt: 1000, note: 'full text' }]);
    expect(r.incomes).toEqual([{ id: 'id2', source: 'Salary', amount: 500, date: '2026-12-01', createdAt: 1001 }]);
  });

  it('summarizes counts, totals and dates', () => {
    const s = summarizeItems([
      item({ date: '2026-12-05', amount: 10.1 }), item({ date: '2026-11-20', amount: 20.2 }),
      item({ kind: 'income', date: '2026-12-01', amount: 500 })]);
    expect(s).toEqual({ expenses: 2, incomes: 1, expenseTotal: 30.3, incomeTotal: 500, from: '2026-11-20', to: '2026-12-05' });
  });

  it('summarizes an empty list', () => {
    expect(summarizeItems([])).toEqual({ expenses: 0, incomes: 0, expenseTotal: 0, incomeTotal: 0, from: '', to: '' });
  });
});

describe('a whole bank statement, end to end', () => {
  const csv = [
    'Txn Date,Value Date,Narration,Chq/Ref No,Withdrawal Amt.,Deposit Amt.,Closing Balance',
    '01/12/2026,01/12/2026,"UPI/SWIGGY/123456/Order, Koramangala",123456,350.00,,10650.00',
    '02/12/2026,02/12/2026,SALARY CREDIT,987,,40000.00,50650.00',
    '03/12/2026,03/12/2026,OPENING NOTE,,,,50650.00',
    '19/12/2026,19/12/2026,Uber ride,555,"1,250.50",,49400.00',
  ].join('\r\n');

  it('parses, maps, converts and flags the note row', () => {
    const parsed = parseCsv(csv);
    if (!parsed.ok) throw new Error(parsed.error);
    const mapping = suggestMapping(parsed.headers);
    const { order } = detectDateOrder(parsed.rows.map(r => r[mapping.date]));
    expect(order).toBe('dmy');

    const r = convertRows(parsed.rows, { mapping, dateOrder: order, signMode: suggestSignMode(parsed.rows, mapping) });
    expect(r.items.map(i => [i.kind, i.date, i.amount, i.category])).toEqual([
      ['expense', '2026-12-01', 350, 'Food'],
      ['income', '2026-12-02', 40000, 'Other'],
      ['expense', '2026-12-19', 1250.5, 'Travel'],
    ]);
    expect(r.items[0].text).toBe('UPI/SWIGGY/123456/Order, Koramangala');
    expect(r.problems).toEqual([{ row: 3, message: 'Missing amount' }]);
  });
});