import { TestBed } from '@angular/core/testing';
import { ExpenseStore, toDateStr } from './expense.store';
import { NewExpense } from '../models/expense.model';

const make = (o: Partial<NewExpense> = {}): NewExpense =>
  ({ title: 'Lunch', amount: 100, category: 'Food', date: '2026-12-01', ...o });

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
});