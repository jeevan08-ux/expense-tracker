import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Budgets, CATEGORIES, Category, Expense, NewExpense } from '../models/expense.model';
import { StorageService } from './storage.service';
import { Income, NewIncome } from '../models/income.model';
import { compareWithLastMonth } from '../utils/month-compare';
import { BackupFile, createBackup } from '../utils/backup';
import { NewRecurringRule, RecurringRule } from '../models/recurring.model';
import { lastOccurrenceOnOrBefore } from '../utils/recurrence';
import { applyRecurring } from '../utils/recurring-apply';

export type SortKey = 'date' | 'amount' | 'title';
export type Preset = 'thisMonth' | 'last30' | 'thisYear';
export interface Filters { search: string; category: Category | 'All'; month: string; from: string; to: string; }
export type RestoreMode = 'replace' | 'merge';
export interface RestoreResult { expenses: number; incomes: number; }

export const toDateStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

@Injectable({ providedIn: 'root' })
export class ExpenseStore {
  private storage = inject(StorageService);

  private all = signal<Expense[]>(this.storage.get<Expense[]>('expenses', []));
  readonly budgets = signal<Budgets>(this.storage.get<Budgets>('budgets', {}));
  readonly filters = signal<Filters>({ search: '', category: 'All', month: '', from: '', to: '' });
  readonly sort = signal<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'date', dir: 'desc' });
  readonly page = signal(1);
  readonly pageSize = 8;
  private incomes = signal<Income[]>(this.storage.get<Income[]>('incomes', []));
  private rules = signal<RecurringRule[]>(this.storage.get<RecurringRule[]>('recurring', []));
  readonly recurringRules = this.rules.asReadonly();

  readonly lastDeleted = signal<Expense | null>(null);
  private undoTimer?: ReturnType<typeof setTimeout>;

  constructor() {
  if (!localStorage.getItem('et:demo')) {
    if (this.all().length === 0) this.seed();
    localStorage.setItem('et:demo', '1');
  }
  effect(() => this.storage.set('expenses', this.all()));
  effect(() => this.storage.set('budgets', this.budgets()));
  effect(() => this.storage.set('incomes', this.incomes()));
  effect(() => this.storage.set('recurring', this.rules()));
}

  private inRange(date: string): boolean {
    const { month, from, to } = this.filters();
    if (month) return date.startsWith(month);
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  }

  readonly months = computed(() =>
    [...new Set(this.all().map(e => e.date.slice(0, 7)))].sort().reverse());

  readonly filtered = computed(() => {
    const { search, category } = this.filters();
    const q = search.trim().toLowerCase();
    return this.all().filter(e =>
      (category === 'All' || e.category === category) &&
      this.inRange(e.date) &&
      (!q || e.title.toLowerCase().includes(q) || (e.note ?? '').toLowerCase().includes(q)));
  });

  readonly sorted = computed(() => {
    const { key, dir } = this.sort();
    const m = dir === 'asc' ? 1 : -1;
    return [...this.filtered()].sort((a, b) =>
      key === 'amount' ? (a.amount - b.amount) * m
      : key === 'title' ? a.title.localeCompare(b.title) * m
      : (a.date.localeCompare(b.date) || a.createdAt - b.createdAt) * m);
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.sorted().length / this.pageSize)));
  readonly currentPage = computed(() => Math.min(this.page(), this.totalPages())); 
  readonly pageItems = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.sorted().slice(start, start + this.pageSize);
  });

  readonly total = computed(() => this.filtered().reduce((s, e) => s + e.amount, 0));

  readonly hasData = computed(() =>
  this.all().length > 0 || this.incomes().length > 0 || Object.keys(this.budgets()).length > 0
    || this.rules().length > 0);

  readonly incomeList = computed(() =>
  this.incomes()
    .filter(i => this.inRange(i.date))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt));

  readonly totalIncome = computed(() => this.incomeList().reduce((s, i) => s + i.amount, 0));

  readonly periodExpenses = computed(() =>
  this.all().filter(e => this.inRange(e.date)).reduce((s, e) => s + e.amount, 0));

  readonly netBalance = computed(() => this.totalIncome() - this.periodExpenses());

  readonly savingsRate = computed(() =>
  this.totalIncome() > 0 ? Math.round((this.netBalance() / this.totalIncome()) * 100) : null);

  readonly byCategory = computed(() => {
    const m: Record<string, number> = {};
    this.filtered().forEach(e => (m[e.category] = (m[e.category] ?? 0) + e.amount));
    return m;
  });

  readonly byMonth = computed(() => {
    const m: Record<string, number> = {};
    this.all().forEach(e => { const k = e.date.slice(0, 7); m[k] = (m[k] ?? 0) + e.amount; });
    return Object.fromEntries(Object.entries(m).sort(([a], [b]) => a.localeCompare(b)));
  });

  readonly incomeByMonth = computed(() => {
    const m: Record<string, number> = {};
    this.incomes().forEach(i => { const k = i.date.slice(0, 7); m[k] = (m[k] ?? 0) + i.amount; });
    return m;
  });

  readonly chartMonths = computed(() =>
    [...new Set([...Object.keys(this.byMonth()), ...Object.keys(this.incomeByMonth())])].sort());

  readonly monthComparison = computed(() => compareWithLastMonth(this.all(), new Date()));
  readonly monthDelta = computed(() => this.monthComparison().delta);

  readonly budgetStatus = computed(() => {
    const month = this.filters().month || toDateStr(new Date()).slice(0, 7);
    const spent: Record<string, number> = {};
    this.all().filter(e => e.date.startsWith(month))
      .forEach(e => (spent[e.category] = (spent[e.category] ?? 0) + e.amount));
    return Object.entries(this.budgets())
      .filter(([, limit]) => (limit ?? 0) > 0)
      .map(([cat, limit]) => ({
        category: cat as Category,
        limit: limit!,
        spent: spent[cat] ?? 0,
        pct: Math.round(((spent[cat] ?? 0) / limit!) * 100),
      }));
  });

  add(e: NewExpense) {
    this.all.update(l => [{ ...e, id: crypto.randomUUID(), createdAt: Date.now() }, ...l]);
  }

  update(id: string, patch: Partial<NewExpense>) {
    this.all.update(l => l.map(e => (e.id === id ? { ...e, ...patch } : e)));
  }

  remove(id: string) {
    const target = this.all().find(e => e.id === id);
    if (!target) return;
    this.all.update(l => l.filter(e => e.id !== id));
    this.lastDeleted.set(target);
    clearTimeout(this.undoTimer);
    this.undoTimer = setTimeout(() => this.lastDeleted.set(null), 6000);
  }

  undo() {
    const e = this.lastDeleted();
    if (!e) return;
    this.all.update(l => [e, ...l]);
    this.lastDeleted.set(null);
    clearTimeout(this.undoTimer);
  }

  addIncome(i: NewIncome) {
    this.incomes.update(l => [{ ...i, id: crypto.randomUUID(), createdAt: Date.now() }, ...l]);
  }

  removeIncome(id: string) {
    this.incomes.update(l => l.filter(i => i.id !== id));
  }

  setFilter(patch: Partial<Filters>) {
    this.filters.update(f => {
      const next = { ...f, ...patch };
      if (patch.month) {
        next.from = '';               
        next.to = '';
      } else if (patch.from || patch.to) {
        next.month = '';             
      }
      if (next.from && next.to && next.from > next.to) {
        [next.from, next.to] = [next.to, next.from]; 
      }
      return next;
    });
    this.page.set(1);
  }

  resetFilters() { this.setFilter({ search: '', category: 'All', month: '', from: '', to: '' }); }

  presetRange(p: Preset): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const from =
    p === 'thisMonth' ? new Date(y, m, 1) :
    p === 'last30'    ? new Date(y, m, now.getDate() - 29) :
                        new Date(y, 0, 1);
  return { from: toDateStr(from), to: toDateStr(now) };
}

setPreset(p: Preset) { this.setFilter(this.presetRange(p)); }

  toggleSort(key: SortKey) {
    this.sort.update(s => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }));
    this.page.set(1);
  }

  setPage(p: number) { this.page.set(Math.min(Math.max(1, p), this.totalPages())); }

  setBudget(category: Category, amount: number | null) {
    this.budgets.update(b => {
      const next = { ...b };
      if (amount && amount > 0) next[category] = amount; else delete next[category];
      return next;
    });
  }

  exportData(): BackupFile {
    return createBackup(this.all(), this.incomes(), this.budgets(), new Date(), this.rules());
  }

  previewMerge(data: BackupFile): { newExpenses: number; newIncomes: number; newRules: number } {
    const haveExpenses = new Set(this.all().map(e => e.id));
    const haveIncomes = new Set(this.incomes().map(i => i.id));
    const haveRules = new Set(this.rules().map(r => r.id));
    return {
      newExpenses: data.expenses.filter(e => !haveExpenses.has(e.id)).length,
      newIncomes: data.incomes.filter(i => !haveIncomes.has(i.id)).length,
      newRules: data.recurring.filter(r => !haveRules.has(r.id)).length,
    };
  }

  addImported(expenses: Expense[], incomes: Income[]) {
    this.all.update(l => [...expenses, ...l]);
    this.incomes.update(l => [...incomes, ...l]);
    this.page.set(1);
  }

  restore(data: BackupFile, mode: RestoreMode): RestoreResult {
    if (mode === 'replace') {
      this.all.set(data.expenses);
      this.incomes.set(data.incomes);
      this.budgets.set(data.budgets);
      this.rules.set(data.recurring);
      clearTimeout(this.undoTimer);
      this.lastDeleted.set(null);
      this.page.set(1);
      return { expenses: data.expenses.length, incomes: data.incomes.length };
    }

    const haveExpenses = new Set(this.all().map(e => e.id));
    const haveIncomes = new Set(this.incomes().map(i => i.id));
    const haveRules = new Set(this.rules().map(r => r.id));
    const newExpenses = data.expenses.filter(e => !haveExpenses.has(e.id));
    const newIncomes = data.incomes.filter(i => !haveIncomes.has(i.id));
    const newRules = data.recurring.filter(r => !haveRules.has(r.id));

    this.all.update(l => [...l, ...newExpenses]);
    this.incomes.update(l => [...l, ...newIncomes]);
    this.rules.update(l => [...l, ...newRules]);
    this.budgets.update(b => ({ ...data.budgets, ...b })); 
    this.page.set(1);
    return { expenses: newExpenses.length, incomes: newIncomes.length };
  }

  addRule(input: NewRecurringRule, mode: 'backfill' | 'fromNext', today: string = toDateStr(new Date())): RecurringRule {
    const rule: RecurringRule = {
      ...input,
      title: input.title.trim(),
      category: input.kind === 'income' ? 'Other' : input.category,
      id: crypto.randomUUID(),
      paused: false,
      createdAt: Date.now(),
    };
    if (mode === 'fromNext') {
      const last = lastOccurrenceOnOrBefore(rule, today);
      if (last) rule.lastGenerated = last;
    }
    this.rules.update(l => [rule, ...l]);
    return rule;
  }

  updateRule(id: string, patch: Partial<NewRecurringRule>, today: string = toDateStr(new Date())) {
    this.rules.update(l => l.map(r => {
      if (r.id !== id) return r;
      const next: RecurringRule = { ...r, ...patch };
      if (patch.title !== undefined) next.title = patch.title.trim();
      if (next.kind === 'income') next.category = 'Other';
      if (next.startDate !== r.startDate || next.frequency !== r.frequency) {
        const last = lastOccurrenceOnOrBefore(next, today); 
        if (last) next.lastGenerated = last; else delete next.lastGenerated;
      }
      return next;
    }));
  }

  setPaused(id: string, paused: boolean, today: string = toDateStr(new Date())) {
    this.rules.update(l => l.map(r => {
      if (r.id !== id || r.paused === paused) return r;
      const next: RecurringRule = { ...r, paused };
      if (!paused) {
        const last = lastOccurrenceOnOrBefore(next, today); 
        if (last) next.lastGenerated = last; else delete next.lastGenerated;
      }
      return next;
    }));
  }

  removeRule(id: string) {
    this.rules.update(l => l.filter(r => r.id !== id));
  }

  applyDueRecurring(today: string = toDateStr(new Date())): number {
    const result = applyRecurring(this.rules(), today);
    if (result.created === 0) return 0;
    this.all.update(l => [...result.expenses, ...l]);
    this.incomes.update(l => [...result.incomes, ...l]);
    this.rules.set(result.rules);
    return result.created;
  }

seed() {
  const now = new Date();
  const titles: Record<Category, string[]> = {
    Food: ['Swiggy order', 'Groceries', 'Cafe coffee', 'Dinner out'],
    Travel: ['Uber ride', 'Train ticket', 'Fuel', 'Bus pass'],
    Rent: ['Monthly rent', 'Maintenance fee'],
    Shopping: ['Amazon order', 'Clothes', 'Headphones', 'Shoes'],
    Bills: ['Electricity bill', 'Internet bill', 'Mobile recharge', 'Water bill'],
    Other: ['Gift', 'Movie night', 'Pharmacy'],
  };
  this.all.set(Array.from({ length: 24 }, (_, i) => {
    const category = CATEGORIES[i % CATEGORIES.length];
    const ago = Math.floor(i / 8);
    const day = 1 + ((i * 3) % 27);
    const d = new Date(now.getFullYear(), now.getMonth() - ago, ago === 0 ? Math.min(day, now.getDate()) : day);
    const list = titles[category];
    return {
      id: crypto.randomUUID(),
      title: list[Math.floor(i / CATEGORIES.length) % list.length],
      amount: 100 + ((i * 137) % 2400),
      category,
      date: toDateStr(d),
      createdAt: Date.now() + i,
    } as Expense;
  }));
  this.budgets.set({ Food: 2500, Travel: 3000, Shopping: 2000 });

  this.incomes.set([
    ...Array.from({ length: 3 }, (_, i) => ({
      id: crypto.randomUUID(),
      source: 'Salary',
      amount: 40000,
      date: toDateStr(new Date(now.getFullYear(), now.getMonth() - i, 1)),
      createdAt: Date.now() + i,
    } as Income)),
    {
      id: crypto.randomUUID(),
      source: 'Freelance project',
      amount: 8000,
      date: toDateStr(new Date(now.getFullYear(), now.getMonth() - 1, 15)),
      createdAt: Date.now() + 10,
    } as Income,
  ]);

  const today = toDateStr(now);
  const demoRules: NewRecurringRule[] = [
    { kind: 'income', title: 'Salary', amount: 40000, category: 'Other', frequency: 'monthly',
      startDate: toDateStr(new Date(now.getFullYear(), now.getMonth() - 2, 1)) },
    { kind: 'expense', title: 'Monthly rent', amount: 12000, category: 'Rent', frequency: 'monthly',
      startDate: toDateStr(new Date(now.getFullYear(), now.getMonth() - 2, 5)) },
    { kind: 'expense', title: 'Netflix', amount: 649, category: 'Bills', frequency: 'monthly',
      startDate: toDateStr(new Date(now.getFullYear(), now.getMonth() - 2, 18)) },
  ];
  this.rules.set(demoRules.map(r => {
    const rule: RecurringRule = { ...r, id: crypto.randomUUID(), paused: false, createdAt: Date.now() };
    const last = lastOccurrenceOnOrBefore(rule, today); // the demo entries already exist, so nothing is due
    if (last) rule.lastGenerated = last;
    return rule;
  }));
}
}