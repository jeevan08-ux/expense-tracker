import { compareWithLastMonth } from './month-compare';
import { Expense } from '../models/expense.model';

const e = (date: string, amount: number): Expense =>
  ({ id: date + amount, title: 'x', amount, category: 'Food', date, createdAt: 0 });

describe('compareWithLastMonth', () => {
  const today = new Date(2026, 11, 18); 

  it('compares the same days of both months', () => {
    const r = compareWithLastMonth([
      e('2026-12-05', 300), e('2026-12-18', 200),   
      e('2026-11-10', 400), e('2026-11-18', 100),   
      e('2026-11-25', 9000),                       
    ], today);
    expect(r.current).toBe(500);
    expect(r.previous).toBe(500);
    expect(r.delta).toBe(0);
  });

  it('reports the percentage change', () => {
    const r = compareWithLastMonth([e('2026-12-02', 150), e('2026-11-02', 100)], today);
    expect(r.delta).toBe(50);
  });

  it('returns null when last month has no spending', () => {
    expect(compareWithLastMonth([e('2026-12-02', 150)], today).delta).toBeNull();
  });

  it('caps the day to the length of a shorter previous month', () => {
    const r = compareWithLastMonth([e('2026-02-28', 100), e('2026-03-31', 100)], new Date(2026, 2, 31));
    expect(r.previous).toBe(100);
    expect(r.current).toBe(100);
  });

  it('handles January comparing with last December', () => {
    const r = compareWithLastMonth([e('2025-12-03', 200), e('2026-01-03', 100)], new Date(2026, 0, 10));
    expect(r.previous).toBe(200);
    expect(r.delta).toBe(-50);
  });

  it('ignores expenses dated after today in the current month', () => {
    const r = compareWithLastMonth([e('2026-12-25', 999), e('2026-12-10', 100)], today);
    expect(r.current).toBe(100);
  });
});