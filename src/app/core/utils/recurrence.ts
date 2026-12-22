import { Frequency, NewRecurringRule, RecurringRule } from '../models/recurring.model';

export const MAX_BACKFILL = 500;
const MAX_STEPS = 10000; 

type Schedule = Pick<RecurringRule, 'startDate' | 'frequency' | 'endDate'>;

const pad = (n: number) => String(n).padStart(2, '0');
const toStr = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const split = (s: string): [number, number, number] => {
  const [y, m, d] = s.split('-').map(Number);
  return [y, m, d];
};
const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate(); 

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = split(s);
  if (y < 1970 || y > 2100) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}


export function occurrenceDate(start: string, frequency: Frequency, n: number): string {
  const [y, m, d] = split(start);
  if (frequency === 'weekly') {
    const dt = new Date(y, m - 1, d + 7 * n);
    return toStr(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }
  const total = m - 1 + (frequency === 'monthly' ? n : 12 * n);
  const year = y + Math.floor(total / 12);
  const month = (total % 12) + 1;
  return toStr(year, month, Math.min(d, daysInMonth(year, month)));
}

const limitFor = (rule: Schedule, today: string) =>
  rule.endDate && rule.endDate < today ? rule.endDate : today;

export function dueDates(rule: Schedule & Pick<RecurringRule, 'lastGenerated'>, today: string): string[] {
  const limit = limitFor(rule, today);
  const out: string[] = [];
  for (let n = 0; n < MAX_STEPS; n++) {
    const date = occurrenceDate(rule.startDate, rule.frequency, n);
    if (date > limit) break;
    if (!rule.lastGenerated || date > rule.lastGenerated) out.push(date);
  }
  return out;
}

export function lastOccurrenceOnOrBefore(rule: Schedule, today: string): string | null {
  const limit = limitFor(rule, today);
  let last: string | null = null;
  for (let n = 0; n < MAX_STEPS; n++) {
    const date = occurrenceDate(rule.startDate, rule.frequency, n);
    if (date > limit) break;
    last = date;
  }
  return last;
}

export function nextOccurrence(rule: Schedule, today: string): string | null {
  for (let n = 0; n < MAX_STEPS; n++) {
    const date = occurrenceDate(rule.startDate, rule.frequency, n);
    if (date > today) return rule.endDate && date > rule.endDate ? null : date;
  }
  return null;
}


const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

export function describeSchedule(startDate: string, frequency: Frequency): string {
  const [y, m, d] = split(startDate);
  if (frequency === 'weekly') return `Every week on ${WEEKDAYS[new Date(y, m - 1, d).getDay()]}`;
  if (frequency === 'monthly') {
    return d > 28
      ? `Monthly on the ${ordinal(d)} (last day in shorter months)`
      : `Monthly on the ${ordinal(d)}`;
  }
  return `Yearly on ${d} ${MONTH_NAMES[m - 1]}`;
}


export function validateRule(rule: NewRecurringRule, today: string, backfill = true): string[] {
  const errors: string[] = [];
  const title = rule.title.trim();
  if (!title || title.length > 60) errors.push('Title must be 1 to 60 characters.');
  if (!Number.isFinite(rule.amount) || rule.amount <= 0) errors.push('Amount must be above 0.');

  if (!isValidDate(rule.startDate)) {
    errors.push('Start date must be a real date.');
  } else {
    if (rule.endDate !== undefined) {
      if (!isValidDate(rule.endDate)) errors.push('End date must be a real date.');
      else if (rule.endDate < rule.startDate) errors.push('End date cannot be before the start date.');
    }
    if (backfill && errors.length === 0) {
      const count = dueDates({ ...rule, lastGenerated: undefined }, today).length;
      if (count > MAX_BACKFILL) {
        errors.push(`This would add ${count} past entries. Choose a later start date (limit ${MAX_BACKFILL}).`);
      }
    }
  }
  return errors;
}



export type RuleStatus = 'active' | 'paused' | 'ended';

export function ruleStatus(rule: RecurringRule, today: string): RuleStatus {
  if (rule.paused) return 'paused';
  return nextOccurrence(rule, today) === null ? 'ended' : 'active';
}

const STATUS_ORDER: Record<RuleStatus, number> = { active: 0, paused: 1, ended: 2 };

export function sortRules(rules: RecurringRule[], today: string): RecurringRule[] {
  const key = (r: RecurringRule) => ({ status: ruleStatus(r, today), next: nextOccurrence(r, today) ?? '9999-12-31' });
  return [...rules].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return STATUS_ORDER[ka.status] - STATUS_ORDER[kb.status]
      || ka.next.localeCompare(kb.next)
      || a.title.localeCompare(b.title);
  });
}

export function upcomingDates(rule: Schedule, today: string, count: number): string[] {
  const out: string[] = [];
  for (let n = 0; n < MAX_STEPS && out.length < count; n++) {
    const date = occurrenceDate(rule.startDate, rule.frequency, n);
    if (rule.endDate && date > rule.endDate) break;
    if (date > today) out.push(date);
  }
  return out;
}