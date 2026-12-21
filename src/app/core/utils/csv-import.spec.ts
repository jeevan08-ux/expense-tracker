import { detectDateOrder, guessCategory, parseAmount, parseDate, suggestMapping } from './csv-import';

describe('suggestMapping', () => {
  it('maps a simple file', () => {
    expect(suggestMapping(['Date', 'Description', 'Amount'])).toEqual(
      { date: 0, description: 1, amount: 2, debit: -1, credit: -1, category: -1 });
  });

  it('maps an Indian bank statement with debit and credit columns', () => {
    const m = suggestMapping(['Txn Date', 'Value Date', 'Narration', 'Chq/Ref No', 'Withdrawal Amt.', 'Deposit Amt.', 'Closing Balance']);
    expect(m).toEqual({ date: 0, description: 2, amount: -1, debit: 4, credit: 5, category: -1 });
  });

  it('is not case sensitive and finds category', () => {
    expect(suggestMapping(['DATE', 'PARTICULARS', 'DEBIT', 'CREDIT'])).toEqual(
      { date: 0, description: 1, amount: -1, debit: 2, credit: 3, category: -1 });
    expect(suggestMapping(['Date', 'Title', 'Amount', 'Category']).category).toBe(3);
  });

  it('matches whole words only', () => {
    expect(suggestMapping(['Update', 'Details']).date).toBe(-1);
  });

  it('returns -1 for everything when nothing matches', () => {
    expect(suggestMapping(['Foo', 'Bar'])).toEqual(
      { date: -1, description: -1, amount: -1, debit: -1, credit: -1, category: -1 });
  });
});

describe('parseAmount', () => {
  it('parses plain and grouped numbers', () => {
    expect(parseAmount('120')).toBe(120);
    expect(parseAmount('1,234.50')).toBe(1234.5);
    expect(parseAmount('₹1,23,456.78')).toBe(123456.78);
    expect(parseAmount('1,234')).toBe(1234);
    expect(parseAmount('1,234,567')).toBe(1234567);
  });

  it('parses European style numbers', () => {
    expect(parseAmount('1.234,56')).toBe(1234.56);
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount('12,50')).toBe(12.5);
    expect(parseAmount('1.234.567')).toBe(1234567);
  });

  it('removes currency text', () => {
    expect(parseAmount('Rs. 500')).toBe(500);
    expect(parseAmount('INR 1,000')).toBe(1000);
    expect(parseAmount('$ 1,000')).toBe(1000);
  });

  it('understands negative styles', () => {
    expect(parseAmount('-500')).toBe(-500);
    expect(parseAmount('(500)')).toBe(-500);
    expect(parseAmount('500-')).toBe(-500);
    expect(parseAmount('−75')).toBe(-75);
    expect(parseAmount('500.00 Dr')).toBe(-500);
    expect(parseAmount('500 CR')).toBe(500);
    expect(parseAmount('+100')).toBe(100);
  });

  it('rounds to two decimals and handles zero', () => {
    expect(parseAmount('10.456')).toBe(10.46);
    expect(parseAmount('0')).toBe(0);
    expect(parseAmount('-0')).toBe(0);
  });

  it('returns null for anything that is not a clean number', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('   ')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('12abc')).toBeNull();
    expect(parseAmount('1,2,3')).toBeNull();
  });
});

describe('parseDate', () => {
  it('parses ISO style dates', () => {
    expect(parseDate('2026-12-19')).toBe('2026-12-19');
    expect(parseDate('2026/12/19')).toBe('2026-12-19');
    expect(parseDate('2026.1.5')).toBe('2026-01-05');
    expect(parseDate('2026-12-19T10:30:00Z')).toBe('2026-12-19');
  });

  it('parses numeric dates in day-first and month-first order', () => {
    expect(parseDate('19/12/2026', 'dmy')).toBe('2026-12-19');
    expect(parseDate('12/19/2026', 'mdy')).toBe('2026-12-19');
    expect(parseDate('03/04/2026', 'dmy')).toBe('2026-04-03');
    expect(parseDate('03/04/2026', 'mdy')).toBe('2026-03-04');
    expect(parseDate('19-12-26')).toBe('2026-12-19');
    expect(parseDate('19/12/2026 10:30')).toBe('2026-12-19');
  });

  it('parses dates with month names', () => {
    expect(parseDate('19 Dec 2026')).toBe('2026-12-19');
    expect(parseDate('19-Dec-2026')).toBe('2026-12-19');
    expect(parseDate('19-Dec-26')).toBe('2026-12-19');
    expect(parseDate('Dec 19, 2026')).toBe('2026-12-19');
    expect(parseDate('December 19 2026')).toBe('2026-12-19');
    expect(parseDate('1st Jan 2026')).toBe('2026-01-01');
  });

  it('rejects impossible and unreadable dates', () => {
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('19/12/1960')).toBeNull();
    expect(parseDate('19 Foo 2026')).toBeNull();
    expect(parseDate('garbage')).toBeNull();
    expect(parseDate('')).toBeNull();
  });
});

describe('detectDateOrder', () => {
  it('detects day-first from a day above 12', () => {
    expect(detectDateOrder(['19/12/2026', '03/04/2026'])).toEqual({ order: 'dmy', ambiguous: false });
  });

  it('detects month-first from a day above 12 in the second position', () => {
    expect(detectDateOrder(['12/19/2026'])).toEqual({ order: 'mdy', ambiguous: false });
  });

  it('is ambiguous when every value could be either', () => {
    expect(detectDateOrder(['03/04/2026', '05/06/2026'])).toEqual({ order: 'dmy', ambiguous: true });
  });

  it('is not ambiguous when there are no numeric dates', () => {
    expect(detectDateOrder(['2026-12-19', '19 Dec 2026'])).toEqual({ order: 'dmy', ambiguous: false });
  });

  it('flags conflicting evidence as ambiguous', () => {
    expect(detectDateOrder(['19/12/2026', '12/19/2026'])).toEqual({ order: 'dmy', ambiguous: true });
  });
});

describe('guessCategory', () => {
  it('guesses food, travel, rent, shopping and bills', () => {
    expect(guessCategory('UPI/SWIGGY/123456/Order')).toBe('Food');
    expect(guessCategory('Zomato order')).toBe('Food');
    expect(guessCategory('Uber ride')).toBe('Travel');
    expect(guessCategory('OLA CABS')).toBe('Travel');
    expect(guessCategory('IRCTC ticket')).toBe('Travel');
    expect(guessCategory('Petrol pump')).toBe('Travel');
    expect(guessCategory('Monthly rent')).toBe('Rent');
    expect(guessCategory('Amazon')).toBe('Shopping');
    expect(guessCategory('Electricity bill')).toBe('Bills');
    expect(guessCategory('Airtel recharge')).toBe('Bills');
    expect(guessCategory('Netflix')).toBe('Bills');
  });

  it('checks food before travel so Uber Eats is food', () => {
    expect(guessCategory('Uber Eats')).toBe('Food');
  });

  it('matches brand prefixes for longer keywords', () => {
    expect(guessCategory('SWIGGYINSTAMART')).toBe('Food');
  });

  it('does not match short keywords inside other words', () => {
    expect(guessCategory('Cola drink')).toBe('Other');
    expect(guessCategory('Business lunch')).toBe('Food');
    expect(guessCategory('Business expenses')).toBe('Other');
  });

  it('falls back to Other', () => {
    expect(guessCategory('Random shop')).toBe('Other');
    expect(guessCategory('')).toBe('Other');
  });
});