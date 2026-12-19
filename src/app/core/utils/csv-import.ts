import { Category } from '../models/expense.model';

export type DateOrder = 'dmy' | 'mdy';

export interface ColumnMapping {
  date: number;
  description: number;
  amount: number;
  debit: number;
  credit: number;
  category: number;
}


const FIELD_KEYWORDS: Record<keyof ColumnMapping, string[]> = {
  date: ['date'],
  debit: ['debit', 'withdrawal', 'withdrawals', 'dr'],
  credit: ['credit', 'deposit', 'deposits', 'cr'],
  amount: ['amount', 'amt'],
  description: ['description', 'narration', 'details', 'particulars', 'title', 'memo', 'payee', 'merchant', 'remarks', 'name'],
  category: ['category'],
};

const FIELD_ORDER: (keyof ColumnMapping)[] = ['date', 'debit', 'credit', 'amount', 'description', 'category'];

export function suggestMapping(headers: string[]): ColumnMapping {
  const words = headers.map(h => h.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const claimed = new Set<number>();
  const mapping: ColumnMapping = { date: -1, description: -1, amount: -1, debit: -1, credit: -1, category: -1 };

  for (const field of FIELD_ORDER) {
    const index = words.findIndex((w, i) => !claimed.has(i) && w.some(x => FIELD_KEYWORDS[field].includes(x)));
    if (index >= 0) {
      mapping[field] = index;
      claimed.add(index);
    }
  }
  return mapping;
}


export function parseAmount(input: string): number | null {
  let s = input.trim().replace(/\u2212/g, '-'); 
  if (!s) return null;

  let negative = false;

  if (/^\(.*\)$/.test(s)) {           
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/\s*(dr|debit)\.?$/i, () => { negative = true; return ''; });
  s = s.replace(/\s*(cr|credit)\.?$/i, '');
  s = s.replace(/₹|rs\.?|inr|usd|eur|gbp|\$|€|£/gi, '').replace(/\s/g, '');

  if (s.startsWith('-')) { negative = true; s = s.slice(1); }
  else if (s.startsWith('+')) s = s.slice(1);
  if (s.endsWith('-')) { negative = true; s = s.slice(0, -1); }

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  if (hasDot && hasComma) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.')
      ? s.replace(/\./g, '').replace(',', '.')
      : s.replace(/,/g, '');
  } else if (hasComma) {
    const thousands = /^\d{1,3}(,\d{2})*,\d{3}$/.test(s) || /^\d{1,3}(,\d{3})+$/.test(s);
    s = thousands ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (hasDot && s.split('.').length > 2) {
    s = s.replace(/\./g, '');         
  }

  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(parseFloat(s) * 100) / 100;
  return n === 0 ? 0 : negative ? -n : n;
}


const ISO_DATE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/;
const NUMERIC_DATE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:\s.*)?$/;
const DAY_MONTH_NAME = /^(\d{1,2})(?:st|nd|rd|th)?[\s\-/.]+([A-Za-z]{3,9})\.?[\s\-/.,]+(\d{2}|\d{4})(?:\s.*)?$/;
const MONTH_NAME_DAY = /^([A-Za-z]{3,9})\.?[\s\-/.]+(\d{1,2})(?:st|nd|rd|th)?[\s\-/.,]+(\d{2}|\d{4})(?:\s.*)?$/;
const MONTH_NAME = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)$/i;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const pad = (n: number) => String(n).padStart(2, '0');
const monthNumber = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
const fullYear = (s: string) => (s.length === 4 ? Number(s) : Number(s) <= 69 ? 2000 + Number(s) : 1900 + Number(s));

function build(y: number, m: number, d: number): string | null {
  if (y < 1970 || y > 2100) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parseDate(input: string, order: DateOrder = 'dmy'): string | null {
  const s = input.trim();
  if (!s) return null;

  let m = ISO_DATE.exec(s);
  if (m) return build(Number(m[1]), Number(m[2]), Number(m[3]));

  m = NUMERIC_DATE.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    return order === 'dmy' ? build(fullYear(m[3]), b, a) : build(fullYear(m[3]), a, b);
  }

  m = DAY_MONTH_NAME.exec(s);
  if (m && MONTH_NAME.test(m[2])) return build(fullYear(m[3]), monthNumber(m[2]), Number(m[1]));

  m = MONTH_NAME_DAY.exec(s);
  if (m && MONTH_NAME.test(m[1])) return build(fullYear(m[3]), monthNumber(m[1]), Number(m[2]));

  return null;
}

export function detectDateOrder(samples: string[]): { order: DateOrder; ambiguous: boolean } {
  let firstAbove12 = false;
  let secondAbove12 = false;
  let numeric = 0;

  for (const raw of samples) {
    const m = NUMERIC_DATE.exec(raw.trim());
    if (!m) continue;
    numeric++;
    if (Number(m[1]) > 12) firstAbove12 = true;
    if (Number(m[2]) > 12) secondAbove12 = true;
  }

  if (firstAbove12 && !secondAbove12) return { order: 'dmy', ambiguous: false };
  if (secondAbove12 && !firstAbove12) return { order: 'mdy', ambiguous: false };
  return { order: 'dmy', ambiguous: numeric > 0 }; // default to day-first
}


const KEYWORDS: [Category, string[]][] = [
  ['Food', ['swiggy', 'zomato', 'restaurant', 'cafe', 'coffee', 'tea', 'grocery', 'groceries', 'supermarket', 'bigbasket',
    'blinkit', 'zepto', 'dmart', 'bakery', 'pizza', 'burger', 'dominos', 'mcdonalds', 'kfc', 'starbucks', 'food', 'lunch',
    'dinner', 'breakfast', 'snacks', 'eats', 'ubereats', 'dining']],
  ['Travel', ['uber', 'ola', 'rapido', 'irctc', 'railway', 'train', 'bus', 'redbus', 'flight', 'indigo', 'airline',
    'makemytrip', 'metro', 'taxi', 'cab', 'cabs', 'petrol', 'fuel', 'diesel', 'toll', 'fastag', 'parking']],
  ['Rent', ['rent', 'landlord', 'maintenance', 'lease']],
  ['Shopping', ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'mall', 'store', 'shopping', 'clothes',
    'shoes', 'decathlon']],
  ['Bills', ['electricity', 'bescom', 'tangedco', 'water', 'gas', 'broadband', 'internet', 'wifi', 'airtel', 'jio',
    'vodafone', 'recharge', 'mobile', 'postpaid', 'prepaid', 'insurance', 'emi', 'loan', 'netflix', 'spotify', 'hotstar',
    'subscription', 'bill', 'bills', 'dth', 'tatasky']],
];

export function guessCategory(description: string): Category {
  const words = description.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  for (const [category, keywords] of KEYWORDS) {
    const hit = words.some(w => keywords.some(k => w === k || (k.length >= 6 && w.startsWith(k))));
    if (hit) return category;
  }
  return 'Other';
}