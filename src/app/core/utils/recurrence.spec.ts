import {
  MAX_BACKFILL, describeSchedule, dueDates, isValidDate, lastOccurrenceOnOrBefore, nextOccurrence,
  occurrenceDate, ruleStatus, sortRules, validateRule, upcomingDates ,
} from './recurrence';
import { NewRecurringRule, RecurringRule } from '../models/recurring.model';

const rule = (over: Partial<NewRecurringRule> = {}): NewRecurringRule =>
  ({ kind: 'expense', title: 'Rent', amount: 12000, category: 'Rent', frequency: 'monthly', startDate: '2026-10-15', ...over });

describe('isValidDate', () => {
  it('accepts real dates and rejects impossible ones', () => {
    expect(isValidDate('2026-12-31')).toBe(true);
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('2026-1-5')).toBe(false);
    expect(isValidDate('1960-01-01')).toBe(false);
    expect(isValidDate('')).toBe(false);
  });
});

describe('occurrenceDate', () => {
  it('steps weekly, including across a month and year end', () => {
    expect([0, 1, 2].map(n => occurrenceDate('2026-12-01', 'weekly', n))).toEqual(['2026-12-01', '2026-12-08', '2026-12-15']);
    expect(occurrenceDate('2026-12-29', 'weekly', 1)).toBe('2027-01-05');
  });

  it('steps monthly across year ends', () => {
    expect(occurrenceDate('2026-11-15', 'monthly', 2)).toBe('2027-01-15');
    expect(occurrenceDate('2026-11-15', 'monthly', 14)).toBe('2028-01-15');
  });

  it('keeps the original day after a short month', () => {
    const dates = [0, 1, 2, 3].map(n => occurrenceDate('2026-01-31', 'monthly', n));
    expect(dates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  });

  it('uses 29 February in a leap year', () => {
    expect(occurrenceDate('2027-12-31', 'monthly', 2)).toBe('2028-02-29');
  });

  it('steps yearly and handles a leap day', () => {
    expect(occurrenceDate('2026-03-15', 'yearly', 3)).toBe('2029-03-15');
    expect(occurrenceDate('2028-02-29', 'yearly', 1)).toBe('2029-02-28');
    expect(occurrenceDate('2028-02-29', 'yearly', 4)).toBe('2032-02-29');
  });
});

describe('dueDates', () => {
  const base = { startDate: '2026-10-15', frequency: 'monthly' as const };

  it('lists every occurrence up to today', () => {
    expect(dueDates(base, '2026-12-20')).toEqual(['2026-10-15', '2026-11-15', '2026-12-15']);
  });

  it('skips what was already generated', () => {
    expect(dueDates({ ...base, lastGenerated: '2026-11-15' }, '2026-12-20')).toEqual(['2026-12-15']);
    expect(dueDates({ ...base, lastGenerated: '2026-12-15' }, '2026-12-20')).toEqual([]);
  });

  it('includes an occurrence that falls on today, and nothing before the start', () => {
    expect(dueDates(base, '2026-10-15')).toEqual(['2026-10-15']);
    expect(dueDates(base, '2026-10-14')).toEqual([]);
  });

  it('stops at the end date, which is inclusive', () => {
    expect(dueDates({ ...base, startDate: '2026-01-10', endDate: '2026-03-10' }, '2026-12-01'))
      .toEqual(['2026-01-10', '2026-02-10', '2026-03-10']);
  });

  it('handles month ends', () => {
    expect(dueDates({ startDate: '2026-01-31', frequency: 'monthly' }, '2026-03-31'))
      .toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
  });

  it('counts weekly occurrences', () => {
    expect(dueDates({ startDate: '2026-12-01', frequency: 'weekly' }, '2026-12-31').length).toBe(5);
  });
});

describe('lastOccurrenceOnOrBefore and nextOccurrence', () => {
  const base = { startDate: '2026-10-15', frequency: 'monthly' as const };

  it('finds the latest occurrence so far', () => {
    expect(lastOccurrenceOnOrBefore(base, '2026-12-20')).toBe('2026-12-15');
    expect(lastOccurrenceOnOrBefore(base, '2026-10-14')).toBeNull();
    expect(lastOccurrenceOnOrBefore({ ...base, endDate: '2026-11-20' }, '2026-12-20')).toBe('2026-11-15');
  });

  it('finds the next occurrence after today', () => {
    expect(nextOccurrence(base, '2026-12-20')).toBe('2027-01-15');
    expect(nextOccurrence(base, '2026-12-15')).toBe('2027-01-15');
    expect(nextOccurrence(base, '2026-09-01')).toBe('2026-10-15');
  });

  it('returns null when the end date comes first', () => {
    expect(nextOccurrence({ ...base, endDate: '2026-12-31' }, '2026-12-20')).toBeNull();
    expect(nextOccurrence({ ...base, endDate: '2027-01-15' }, '2026-12-20')).toBe('2027-01-15');
  });
});

describe('describeSchedule', () => {
  it('describes weekly, monthly and yearly schedules', () => {
    expect(describeSchedule('2026-12-21', 'weekly')).toBe('Every week on Monday');
    expect(describeSchedule('2026-12-15', 'monthly')).toBe('Monthly on the 15th');
    expect(describeSchedule('2026-03-15', 'yearly')).toBe('Yearly on 15 March');
  });

  it('uses the right ordinal endings', () => {
    const day = (d: number) => describeSchedule(`2026-12-${String(d).padStart(2, '0')}`, 'monthly');
    expect(day(1)).toBe('Monthly on the 1st');
    expect(day(2)).toBe('Monthly on the 2nd');
    expect(day(3)).toBe('Monthly on the 3rd');
    expect(day(11)).toBe('Monthly on the 11th');
    expect(day(12)).toBe('Monthly on the 12th');
    expect(day(13)).toBe('Monthly on the 13th');
    expect(day(22)).toBe('Monthly on the 22nd');
    expect(day(23)).toBe('Monthly on the 23rd');
  });

  it('explains days that do not exist in every month', () => {
    expect(describeSchedule('2026-12-31', 'monthly')).toBe('Monthly on the 31st (last day in shorter months)');
  });
});

describe('validateRule', () => {
  const today = '2026-12-20';

  it('accepts a good rule', () => {
    expect(validateRule(rule(), today)).toEqual([]);
  });

  it('checks the title and amount', () => {
    expect(validateRule(rule({ title: '   ' }), today)).toEqual(['Title must be 1 to 60 characters.']);
    expect(validateRule(rule({ title: 'x'.repeat(61) }), today).length).toBe(1);
    expect(validateRule(rule({ amount: 0 }), today)).toEqual(['Amount must be above 0.']);
    expect(validateRule(rule({ amount: NaN }), today).length).toBe(1);
  });

  it('checks the dates', () => {
    expect(validateRule(rule({ startDate: '2026-02-30' }), today)).toEqual(['Start date must be a real date.']);
    expect(validateRule(rule({ endDate: 'nope' }), today)).toEqual(['End date must be a real date.']);
    expect(validateRule(rule({ endDate: '2026-10-01' }), today)).toEqual(['End date cannot be before the start date.']);
  });

  it('limits how many past entries a new rule can create', () => {
    const errors = validateRule(rule({ frequency: 'weekly', startDate: '2010-01-04' }), today);
    expect(errors.length).toBe(1);
    expect(errors[0]).toContain(`limit ${MAX_BACKFILL}`);
    expect(validateRule(rule({ frequency: 'weekly', startDate: '2010-01-04' }), today, false)).toEqual([]);
  });
});

describe('ruleStatus and sortRules', () => {
  const today = '2026-12-20';
  const full = (over: Partial<RecurringRule> = {}): RecurringRule => ({
    id: 'r', kind: 'expense', title: 'Rent', amount: 100, category: 'Rent', frequency: 'monthly',
    startDate: '2026-10-15', paused: false, createdAt: 1, ...over,
  });

  it('tells active, paused and ended rules apart', () => {
    expect(ruleStatus(full(), today)).toBe('active');
    expect(ruleStatus(full({ startDate: '2027-02-01' }), today)).toBe('active');
    expect(ruleStatus(full({ paused: true }), today)).toBe('paused');
    expect(ruleStatus(full({ endDate: '2026-12-31' }), today)).toBe('ended');
    expect(ruleStatus(full({ paused: true, endDate: '2026-11-01' }), today)).toBe('paused');
  });

  it('sorts active rules by next date, then paused, then ended', () => {
    const sorted = sortRules([
      full({ id: 'ended', title: 'A', endDate: '2026-12-31' }),
      full({ id: 'paused', title: 'B', paused: true }),
      full({ id: 'later', title: 'C', startDate: '2026-10-25' }),
      full({ id: 'sooner', title: 'D', startDate: '2026-10-22' }),
    ], today);
    expect(sorted.map(r => r.id)).toEqual(['sooner', 'later', 'paused', 'ended']);
  });

  it('sorts ties by title and does not change the input', () => {
    const input = [full({ id: 'b', title: 'Beta' }), full({ id: 'a', title: 'Alpha' })];
    expect(sortRules(input, today).map(r => r.id)).toEqual(['a', 'b']);
    expect(input.map(r => r.id)).toEqual(['b', 'a']);
  });
});

describe('upcomingDates', () => {
  const base = { startDate: '2026-10-15', frequency: 'monthly' as const };

  it('lists the next occurrences after today', () => {
    expect(upcomingDates(base, '2026-12-20', 3)).toEqual(['2027-01-15', '2027-02-15', '2027-03-15']);
  });

  it('starts with the start date when it is in the future', () => {
    expect(upcomingDates({ ...base, startDate: '2027-02-01' }, '2026-12-20', 2)).toEqual(['2027-02-01', '2027-03-01']);
  });

  it('stops at the end date, which is inclusive', () => {
    expect(upcomingDates({ ...base, endDate: '2027-02-15' }, '2026-12-20', 5)).toEqual(['2027-01-15', '2027-02-15']);
  });

  it('returns nothing when the rule has ended', () => {
    expect(upcomingDates({ ...base, endDate: '2026-12-31' }, '2026-12-20', 3)).toEqual([]);
  });
});