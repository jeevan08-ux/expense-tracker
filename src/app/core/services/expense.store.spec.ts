import { TestBed } from '@angular/core/testing';
import { ExpenseStore, toDateStr } from './expense.store';
import { Budgets, Expense, NewExpense } from '../models/expense.model';
import { Income } from '../models/income.model';
import { createBackup, parseBackup } from '../utils/backup';
import { NewRecurringRule } from '../models/recurring.model';

const make = (o: Partial<NewExpense> = {}): NewExpense =>
  ({ title: 'Lunch', amount: 100, category: 'Food', date: '2026-12-01', ...o });

const exp = (id: string, amount = 50): Expense =>
  ({ id, title: 'T' + id, amount, category: 'Travel', date: '2026-12-02', createdAt: 1 });

const rentRule = (over: Partial<NewRecurringRule> = {}): NewRecurringRule =>
  ({ kind: 'expense', title: 'Rent', amount: 12000, category: 'Rent', frequency: 'monthly', startDate: '2026-10-15', ...over });

const backupOf = (expenses: Expense[], incomes: Income[] = [], budgets: Budgets = {}) =>
  createBackup(expenses, incomes, budgets);

describe('ExpenseStore', () => {
  let store: ExpenseStore;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('et:demo', '1'); 
    TestBed.configureTestingModule({});
    store = TestBed.inject(ExpenseStore);
  });

  it('adds expenses and computes the total', () => {
    store.add(make({ amount: 100 }));
    store.add(make({ amount: 250 }));
    expect(store.total()).toBe(350);
  });

  it('filters by category and search text', () => {
    store.add(make({ title: 'Pizza' }));
    store.add(make({ title: 'Bus', category: 'Travel' }));
    store.setFilter({ category: 'Travel' });
    expect(store.filtered().length).toBe(1);
    store.setFilter({ category: 'All', search: 'piz' });
    expect(store.filtered()[0].title).toBe('Pizza');
  });

  it('sorts by amount ascending after toggling twice', () => {
    store.add(make({ amount: 300 }));
    store.add(make({ amount: 50 }));
    store.toggleSort('amount');
    store.toggleSort('amount');
    expect(store.sorted()[0].amount).toBe(50);
  });

  it('removes an expense and restores it with undo', () => {
    store.add(make());
    const id = store.sorted()[0].id;
    store.remove(id);
    expect(store.sorted().length).toBe(0);
    store.undo();
    expect(store.sorted().length).toBe(1);
  });

  it('keeps the current page valid after deleting the last row of a page', () => {
    for (let i = 0; i < 9; i++) store.add(make({ title: 'T' + i }));
    store.setPage(2);
    expect(store.currentPage()).toBe(2);
    store.remove(store.pageItems()[0].id);
    expect(store.currentPage()).toBe(1);
  });

  it('flags a budget as over 100% when spending exceeds the limit', () => {
    const month = toDateStr(new Date()).slice(0, 7);
    store.add(make({ amount: 1500, date: month + '-02' }));
    store.setBudget('Food', 1000);
    expect(store.budgetStatus()[0].pct).toBe(150);
  });

  it('formats local dates without timezone shift', () => {
    expect(toDateStr(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('adds income and computes net balance and savings rate', () => {
    store.add(make({ amount: 300 }));
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-12-01' });
    expect(store.totalIncome()).toBe(1000);
    expect(store.netBalance()).toBe(700);
    expect(store.savingsRate()).toBe(70);
  });

  it('net balance ignores category filters', () => {
    store.add(make({ amount: 300, category: 'Food' }));
    store.add(make({ amount: 200, category: 'Travel' }));
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-12-01' });
    store.setFilter({ category: 'Food' });
    expect(store.netBalance()).toBe(500);
  });

  it('limits income to the selected month', () => {
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-11-01' });
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-12-01' });
    store.setFilter({ month: '2026-12' });
    expect(store.totalIncome()).toBe(1000);
  });

  it('savings rate is null when there is no income', () => {
    expect(store.savingsRate()).toBeNull();
  });

  it('groups income by month', () => {
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-11-05' });
    store.addIncome({ source: 'Bonus', amount: 500, date: '2026-11-20' });
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-12-05' });
    expect(store.incomeByMonth()).toEqual({ '2026-11': 1500, '2026-12': 1000 });
  });

  it('chart months combine expense and income months in order', () => {
    store.add(make({ date: '2026-10-10' }));
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-12-05' });
    expect(store.chartMonths()).toEqual(['2026-10', '2026-12']);
  });

  it('filters expenses and income by date range', () => {
    store.add(make({ amount: 100, date: '2026-12-01' }));
    store.add(make({ amount: 200, date: '2026-12-10' }));
    store.add(make({ amount: 300, date: '2026-12-20' }));
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-12-10' });
    store.setFilter({ from: '2026-12-05', to: '2026-12-15' });
    expect(store.filtered().length).toBe(1);
    expect(store.total()).toBe(200);
    expect(store.totalIncome()).toBe(1000);
    expect(store.netBalance()).toBe(800);
  });

  it('supports open-ended ranges', () => {
    store.add(make({ date: '2026-12-01' }));
    store.add(make({ date: '2026-12-20' }));
    store.setFilter({ from: '2026-12-10' });
    expect(store.filtered().length).toBe(1);
    store.setFilter({ from: '', to: '2026-12-10' });
    expect(store.filtered().length).toBe(1);
  });

  it('picking a month clears the range, and a range clears the month', () => {
    store.setFilter({ from: '2026-12-01', to: '2026-12-31' });
    store.setFilter({ month: '2026-11' });
    expect(store.filters().from).toBe('');
    expect(store.filters().to).toBe('');
    store.setFilter({ from: '2026-12-01' });
    expect(store.filters().month).toBe('');
  });

  it('swaps a reversed range', () => {
    store.setFilter({ from: '2026-12-20', to: '2026-12-10' });
    expect(store.filters().from).toBe('2026-12-10');
    expect(store.filters().to).toBe('2026-12-20');
  });

  it('last-30-days preset covers 30 days ending today', () => {
    store.setPreset('last30');
    const { from, to } = store.filters();
    const days = (new Date(to).getTime() - new Date(from).getTime()) / 86400000;
    expect(days).toBe(29);
    expect(to).toBe(toDateStr(new Date()));
  });

  it('this-year preset starts on 1 January', () => {
    expect(store.presetRange('thisYear').from).toBe(`${new Date().getFullYear()}-01-01`);
  });

  it('exports current data as a backup', () => {
    store.add(make({ amount: 100 }));
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-12-01' });
    store.setBudget('Food', 2500);
    const b = store.exportData();
    expect(b.app).toBe('ExpenseIQ');
    expect(b.expenses.length).toBe(1);
    expect(b.incomes.length).toBe(1);
    expect(b.budgets).toEqual({ Food: 2500 });
  });

  it('hasData reflects whether anything is stored', () => {
    expect(store.hasData()).toBe(false);
    store.add(make());
    expect(store.hasData()).toBe(true);
  });

  it('replace restore swaps everything', () => {
    store.add(make({ title: 'Old' }));
    store.addIncome({ source: 'Old', amount: 5, date: '2026-12-01' });
    const r = store.restore(backupOf([exp('x1')]), 'replace');
    expect(r).toEqual({ expenses: 1, incomes: 0 });
    expect(store.sorted().map(e => e.id)).toEqual(['x1']);
    expect(store.totalIncome()).toBe(0);
  });

  it('merge restore adds new records and keeps existing ones', () => {
    store.add(make({ title: 'Mine' }));
    const r = store.restore(backupOf([exp('x1'), exp('x2')]), 'merge');
    expect(r).toEqual({ expenses: 2, incomes: 0 });
    expect(store.sorted().length).toBe(3);
  });

  it('merge restore skips ids that already exist', () => {
    store.restore(backupOf([exp('x1', 50)]), 'replace');
    const r = store.restore(backupOf([exp('x1', 999)]), 'merge');
    expect(r.expenses).toBe(0);
    expect(store.total()).toBe(50);
  });

  it('merge restore never overwrites an existing budget', () => {
    store.setBudget('Food', 1000);
    store.restore(backupOf([], [], { Food: 5, Travel: 3000 }), 'merge');
    expect(store.budgets()).toEqual({ Food: 1000, Travel: 3000 });
  });

  it('replace restore clears the undo toast', () => {
    store.add(make());
    store.remove(store.sorted()[0].id);
    expect(store.lastDeleted()).not.toBeNull();
    store.restore(backupOf([]), 'replace');
    expect(store.lastDeleted()).toBeNull();
  });

  it('previews how many records a merge would add', () => {
    store.restore(backupOf([exp('x1')]), 'replace');
    expect(store.previewMerge(backupOf([exp('x1'), exp('x2')]))).toEqual({ newExpenses: 1, newIncomes: 0, newRules: 0 });
  });

  it('a backup exported by the store restores cleanly through the parser', () => {
    store.add(make({ amount: 100 }));
    store.addIncome({ source: 'Salary', amount: 1000, date: '2026-12-01' });
    store.setBudget('Food', 2500);
    const parsed = parseBackup(JSON.stringify(store.exportData()));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    store.restore(parsed.data, 'replace');
    expect(store.total()).toBe(100);
    expect(store.totalIncome()).toBe(1000);
    expect(store.budgets()).toEqual({ Food: 2500 });
  });

  it('adds imported records alongside existing ones', () => {
    store.add(make({ title: 'Old' }));
    store.addImported([exp('x1')], [{ id: 'i9', source: 'Bonus', amount: 100, date: '2026-12-02', createdAt: 1 }]);
    expect(store.sorted().length).toBe(2);
    expect(store.totalIncome()).toBe(100);
  });

  describe('recurring rules', () => {
    it('adds a rule and creates its past entries', () => {
      store.addRule(rentRule(), 'backfill', '2026-12-20');
      expect(store.applyDueRecurring('2026-12-20')).toBe(3);
      expect(store.sorted().length).toBe(3);
      expect(store.total()).toBe(36000);
      expect(store.recurringRules()[0].lastGenerated).toBe('2026-12-15');
    });

    it('creates nothing when applied again', () => {
      store.addRule(rentRule(), 'backfill', '2026-12-20');
      store.applyDueRecurring('2026-12-20');
      expect(store.applyDueRecurring('2026-12-20')).toBe(0);
      expect(store.sorted().length).toBe(3);
    });

    it('can start from the next occurrence without creating past entries', () => {
      store.addRule(rentRule(), 'fromNext', '2026-12-20');
      expect(store.applyDueRecurring('2026-12-20')).toBe(0);
      expect(store.applyDueRecurring('2027-01-20')).toBe(1);
      expect(store.sorted()[0].date).toBe('2027-01-15');
    });

    it('does not bring back an entry that was deleted', () => {
      store.addRule(rentRule(), 'backfill', '2026-12-20');
      store.applyDueRecurring('2026-12-20');
      store.remove(store.sorted()[0].id);
      expect(store.applyDueRecurring('2026-12-20')).toBe(0);
      expect(store.sorted().length).toBe(2);
    });

    it('creates income entries for income rules and forces the category', () => {
      const rule = store.addRule(rentRule({ kind: 'income', title: ' Salary ', amount: 40000, category: 'Food' }), 'backfill', '2026-11-20');
      expect(rule.title).toBe('Salary');
      expect(rule.category).toBe('Other');
      expect(store.applyDueRecurring('2026-11-20')).toBe(2);
      expect(store.totalIncome()).toBe(80000);
      expect(store.sorted().length).toBe(0);
    });

    it('pausing stops new entries and resuming skips the ones missed', () => {
      const rule = store.addRule(rentRule(), 'backfill', '2026-12-20');
      store.applyDueRecurring('2026-12-20');
      store.setPaused(rule.id, true);
      expect(store.applyDueRecurring('2027-03-20')).toBe(0);
      store.setPaused(rule.id, false, '2027-03-20');
      expect(store.recurringRules()[0].paused).toBe(false);
      expect(store.applyDueRecurring('2027-03-20')).toBe(0);
      expect(store.applyDueRecurring('2027-04-20')).toBe(1);
      expect(store.sorted()[0].date).toBe('2027-04-15');
    });

    it('changing the schedule never creates past entries', () => {
      const rule = store.addRule(rentRule(), 'backfill', '2026-12-20');
      store.applyDueRecurring('2026-12-20');
      store.updateRule(rule.id, { frequency: 'weekly' }, '2026-12-20');
      expect(store.applyDueRecurring('2026-12-20')).toBe(0);
      expect(store.applyDueRecurring('2026-12-29')).toBe(1);
    });

    it('editing the amount affects only future entries', () => {
      const rule = store.addRule(rentRule(), 'backfill', '2026-12-20');
      store.applyDueRecurring('2026-12-20');
      store.updateRule(rule.id, { amount: 13000, title: ' House rent ' }, '2026-12-20');
      store.applyDueRecurring('2027-01-20');
      const [newest, ...older] = store.sorted();
      expect(newest.amount).toBe(13000);
      expect(newest.title).toBe('House rent');
      expect(older.every(e => e.amount === 12000 && e.title === 'Rent')).toBe(true);
    });

    it('an end date can be removed again', () => {
      const rule = store.addRule(rentRule({ endDate: '2026-11-30' }), 'backfill', '2027-06-01');
      store.applyDueRecurring('2027-06-01');
      expect(store.sorted().length).toBe(2);
      store.updateRule(rule.id, { endDate: undefined }, '2027-06-01');
      expect(store.recurringRules()[0].endDate).toBeUndefined();
      expect(store.applyDueRecurring('2027-06-01')).toBeGreaterThan(0);
    });

    it('removing a rule keeps the entries it already created', () => {
      const rule = store.addRule(rentRule(), 'backfill', '2026-12-20');
      store.applyDueRecurring('2026-12-20');
      store.removeRule(rule.id);
      expect(store.recurringRules()).toEqual([]);
      expect(store.sorted().length).toBe(3);
      expect(store.applyDueRecurring('2027-06-01')).toBe(0);
    });

    it('ignores an unknown id', () => {
      store.addRule(rentRule(), 'backfill', '2026-12-20');
      store.updateRule('nope', { amount: 1 });
      store.setPaused('nope', true);
      store.removeRule('nope');
      expect(store.recurringRules().length).toBe(1);
    });
  });

  describe('recurring rules in backups', () => {
    it('exports the rules', () => {
      store.addRule(rentRule(), 'fromNext', '2026-12-20');
      expect(store.exportData().recurring.length).toBe(1);
      expect(store.exportData().recurring[0].title).toBe('Rent');
    });

    it('counts rules as data', () => {
      expect(store.hasData()).toBe(false);
      store.addRule(rentRule(), 'fromNext', '2026-12-20');
      expect(store.hasData()).toBe(true);
    });

    it('replace restore replaces the rules too', () => {
      store.addRule(rentRule(), 'backfill', '2026-12-20');
      store.restore(createBackup([], [], {}), 'replace');
      expect(store.recurringRules()).toEqual([]);
    });

    it('merge restore adds new rules and never overwrites an existing one', () => {
      store.addRule(rentRule(), 'fromNext', '2026-12-20');
      const mine = store.recurringRules()[0];
      const backup = createBackup([], [], {}, new Date(), [{ ...mine, title: 'Changed' }, { ...mine, id: 'new-rule' }]);
      store.restore(backup, 'merge');
      expect(store.recurringRules().length).toBe(2);
      expect(store.recurringRules().find(r => r.id === mine.id)?.title).toBe('Rent');
    });

    it('previews how many rules a merge would add', () => {
      store.addRule(rentRule(), 'fromNext', '2026-12-20');
      const mine = store.recurringRules()[0];
      const backup = createBackup([], [], {}, new Date(), [mine, { ...mine, id: 'new-rule' }]);
      expect(store.previewMerge(backup)).toEqual({ newExpenses: 0, newIncomes: 0, newRules: 1 });
    });

    it('a backup exported by the store restores rules and links through the parser', () => {
      store.addRule(rentRule(), 'backfill', '2026-12-20');
      store.applyDueRecurring('2026-12-20');
      const json = JSON.stringify(store.exportData());
      store.restore(createBackup([], [], {}), 'replace');
      expect(store.recurringRules()).toEqual([]);

      const parsed = parseBackup(json);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      store.restore(parsed.data, 'replace');
      expect(store.recurringRules().length).toBe(1);
      expect(store.recurringRules()[0].lastGenerated).toBe('2026-12-15');
      expect(store.sorted().length).toBe(3);
      expect(store.sorted().every(e => e.recurringId === store.recurringRules()[0].id)).toBe(true);
      expect(store.applyDueRecurring('2026-12-20')).toBe(0);
    });

    it('a restored rule creates what came due since the backup', () => {
      const rule = {
        id: 'r1', kind: 'expense' as const, title: 'Rent', amount: 100, category: 'Rent' as const,
        frequency: 'monthly' as const, startDate: '2026-10-15', paused: false, lastGenerated: '2026-11-15', createdAt: 1,
      };
      store.restore(createBackup([], [], {}, new Date(), [rule]), 'replace');
      expect(store.applyDueRecurring('2027-01-20')).toBe(2);
    });

    it('demo rules do not create duplicate entries', () => {
      store.seed();
      expect(store.recurringRules().length).toBe(3);
      expect(store.recurringRules().every(r => r.lastGenerated !== undefined)).toBe(true);
      expect(store.applyDueRecurring()).toBe(0);
    });
  });
});