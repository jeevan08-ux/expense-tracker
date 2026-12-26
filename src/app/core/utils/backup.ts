import { Budgets, CATEGORIES, Category, Expense } from '../models/expense.model';
import { Income } from '../models/income.model';
import { Frequency, RecurringKind, RecurringRule } from '../models/recurring.model';
import { isValidDate as isSupportedDate } from './recurrence';

export const BACKUP_VERSION = 1;
export const MAX_RECORDS = 10000;
export const MAX_FILE_BYTES = 5 * 1024 * 1024; 
const MAX_ERRORS = 10;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface BackupFile {
  app: 'ExpenseIQ';
  version: number;
  exportedAt: string;
  expenses: Expense[];
  incomes: Income[];
  budgets: Budgets;
  recurring: RecurringRule[];
}

export type ParseResult = { ok: true; data: BackupFile } | { ok: false; errors: string[] };

export function createBackup(
  expenses: Expense[], incomes: Income[], budgets: Budgets, now = new Date(), recurring: RecurringRule[] = [],
): BackupFile {
  return { app: 'ExpenseIQ', version: BACKUP_VERSION, exportedAt: now.toISOString(), expenses, incomes, budgets, recurring };
}

export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `expenseiq-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max;

const isMoney = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0;

function isValidDate(s: unknown): s is string {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

const isRuleDate = (s: unknown): s is string => typeof s === 'string' && isSupportedDate(s);

export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The file is not valid JSON. Choose a backup exported from ExpenseIQ (.json).'] };
  }

  if (!isObj(raw) || raw['app'] !== 'ExpenseIQ') {
    return { ok: false, errors: ['This is not an ExpenseIQ backup. Only .json files exported from ExpenseIQ can be imported here.'] };
  }
  if (raw['version'] !== BACKUP_VERSION) {
    return { ok: false, errors: ['Unsupported backup version.'] };
  }

  const rawExpenses = raw['expenses'];
  const rawIncomes = raw['incomes'];
  if (!Array.isArray(rawExpenses) || !Array.isArray(rawIncomes)) {
    return { ok: false, errors: ['The backup must contain lists of expenses and incomes.'] };
  }
  if (rawExpenses.length > MAX_RECORDS || rawIncomes.length > MAX_RECORDS) {
    return { ok: false, errors: [`Too many records in the file (limit ${MAX_RECORDS} of each kind).`] };
  }

  const rawRules = raw['recurring'] ?? [];
  if (!Array.isArray(rawRules)) {
    return { ok: false, errors: ['The recurring rules must be a list.'] };
  }
  if (rawRules.length > MAX_RECORDS) {
    return { ok: false, errors: [`Too many recurring rules in the file (limit ${MAX_RECORDS}).`] };
  }

  const errors: string[] = [];
  let skipped = 0;
  const bad = (msg: string) => { if (errors.length < MAX_ERRORS) errors.push(msg); else skipped++; };

  const expenses: Expense[] = [];
  const seenExpense = new Set<string>();
  rawExpenses.forEach((r: unknown, i: number) => {
    const label = `Expense #${i + 1}`;
    if (!isObj(r)) return bad(`${label}: not an object.`);
    const { id, title, amount, category, date, note, createdAt, recurringId } = r;

    const problems: string[] = [];
    if (!isText(id, 100)) problems.push('missing id');
    else if (seenExpense.has(id)) problems.push('duplicate id');
    if (!isText(title, 60)) problems.push('title must be 1 to 60 characters');
    if (!isMoney(amount)) problems.push('amount must be a number above 0');
    if (!CATEGORIES.includes(category as Category)) problems.push('unknown category');
    if (!isValidDate(date)) problems.push('date must be a real date as YYYY-MM-DD');
    if (note !== undefined && typeof note !== 'string') problems.push('note must be text');
    if (createdAt !== undefined && !(typeof createdAt === 'number' && Number.isFinite(createdAt))) {
      problems.push('createdAt must be a number');
    }
    if (recurringId !== undefined && !isText(recurringId, 100)) problems.push('recurringId must be text');
    if (problems.length) return bad(`${label}: ${problems.join('; ')}.`);

    seenExpense.add(id as string);
    const item: Expense = {
      id: id as string,
      title: (title as string).trim(),
      amount: amount as number,
      category: category as Category,
      date: date as string,
      createdAt: (createdAt as number | undefined) ?? 0,
    };
    if (typeof note === 'string' && note.trim()) item.note = note.trim();
    if (typeof recurringId === 'string') item.recurringId = recurringId;
    expenses.push(item);
  });

  const incomes: Income[] = [];
  const seenIncome = new Set<string>();
  rawIncomes.forEach((r: unknown, i: number) => {
    const label = `Income #${i + 1}`;
    if (!isObj(r)) return bad(`${label}: not an object.`);
    const { id, source, amount, date, note, createdAt, recurringId } = r;

    const problems: string[] = [];
    if (!isText(id, 100)) problems.push('missing id');
    else if (seenIncome.has(id)) problems.push('duplicate id');
    if (!isText(source, 60)) problems.push('source must be 1 to 60 characters');
    if (!isMoney(amount)) problems.push('amount must be a number above 0');
    if (!isValidDate(date)) problems.push('date must be a real date as YYYY-MM-DD');
    if (note !== undefined && typeof note !== 'string') problems.push('note must be text');
    if (createdAt !== undefined && !(typeof createdAt === 'number' && Number.isFinite(createdAt))) {
      problems.push('createdAt must be a number');
    }
    if (recurringId !== undefined && !isText(recurringId, 100)) problems.push('recurringId must be text');
    if (problems.length) return bad(`${label}: ${problems.join('; ')}.`);

    seenIncome.add(id as string);
    const item: Income = {
      id: id as string,
      source: (source as string).trim(),
      amount: amount as number,
      date: date as string,
      createdAt: (createdAt as number | undefined) ?? 0,
    };
    if (typeof note === 'string' && note.trim()) item.note = note.trim();
    if (typeof recurringId === 'string') item.recurringId = recurringId;
    incomes.push(item);
  });

  const recurring: RecurringRule[] = [];
  const seenRule = new Set<string>();
  rawRules.forEach((r: unknown, i: number) => {
    const label = `Recurring rule #${i + 1}`;
    if (!isObj(r)) return bad(`${label}: not an object.`);
    const { id, kind, title, amount, category, frequency, startDate, endDate, paused, lastGenerated, createdAt } = r;

    const problems: string[] = [];
    if (!isText(id, 100)) problems.push('missing id');
    else if (seenRule.has(id)) problems.push('duplicate id');
    if (kind !== 'expense' && kind !== 'income') problems.push('kind must be expense or income');
    if (!isText(title, 60)) problems.push('title must be 1 to 60 characters');
    if (!isMoney(amount)) problems.push('amount must be a number above 0');
    if (!CATEGORIES.includes(category as Category)) problems.push('unknown category');
    if (frequency !== 'weekly' && frequency !== 'monthly' && frequency !== 'yearly') {
      problems.push('frequency must be weekly, monthly or yearly');
    }
    if (!isRuleDate(startDate)) {
      problems.push('start date must be a real date as YYYY-MM-DD');
    } else if (endDate !== undefined && (!isRuleDate(endDate) || endDate < startDate)) {
      problems.push('end date must be a real date on or after the start date');
    }
    if (lastGenerated !== undefined && !isRuleDate(lastGenerated)) problems.push('lastGenerated must be a real date');
    if (paused !== undefined && typeof paused !== 'boolean') problems.push('paused must be true or false');
    if (createdAt !== undefined && !(typeof createdAt === 'number' && Number.isFinite(createdAt))) {
      problems.push('createdAt must be a number');
    }
    if (problems.length) return bad(`${label}: ${problems.join('; ')}.`);

    seenRule.add(id as string);
    const rule: RecurringRule = {
      id: id as string,
      kind: kind as RecurringKind,
      title: (title as string).trim(),
      amount: amount as number,
      category: (kind === 'income' ? 'Other' : category) as Category,
      frequency: frequency as Frequency,
      startDate: startDate as string,
      paused: paused === true,
      createdAt: (createdAt as number | undefined) ?? 0,
    };
    if (endDate !== undefined) rule.endDate = endDate as string;
    if (lastGenerated !== undefined) rule.lastGenerated = lastGenerated as string;
    recurring.push(rule);
  });

  const budgets: Budgets = {};
  const rawBudgets = raw['budgets'] ?? {};
  if (!isObj(rawBudgets)) {
    bad('"budgets" must be an object.');
  } else {
    for (const [cat, limit] of Object.entries(rawBudgets)) {
      if (!CATEGORIES.includes(cat as Category)) bad(`Budget "${cat}": unknown category.`);
      else if (!isMoney(limit)) bad(`Budget "${cat}": limit must be a number above 0.`);
      else budgets[cat as Category] = limit;
    }
  }

  if (errors.length) {
    if (skipped) errors.push(`...and ${skipped} more problems.`);
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      app: 'ExpenseIQ',
      version: BACKUP_VERSION,
      exportedAt: typeof raw['exportedAt'] === 'string' ? raw['exportedAt'] : '',
      expenses,
      incomes,
      budgets,
      recurring,
    },
  };
}