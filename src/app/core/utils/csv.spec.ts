import { MAX_RECORDS } from './backup';
import { parseCsv } from './csv';

const ok = (text: string) => {
  const r = parseCsv(text);
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('parseCsv', () => {
  it('parses a simple file into headers and rows', () => {
    const r = ok('Date,Description,Amount\n2026-12-01,Lunch,120\n2026-12-02,Tea,20');
    expect(r.headers).toEqual(['Date', 'Description', 'Amount']);
    expect(r.rows).toEqual([['2026-12-01', 'Lunch', '120'], ['2026-12-02', 'Tea', '20']]);
    expect(r.delimiter).toBe(',');
  });

  it('handles quoted fields that contain the delimiter', () => {
    expect(ok('a,b\n"Smith, John",5').rows).toEqual([['Smith, John', '5']]);
  });

  it('handles escaped quotes inside quoted fields', () => {
    expect(ok('a,b\n"He said ""hi""",5').rows).toEqual([['He said "hi"', '5']]);
  });

  it('handles a line break inside a quoted field', () => {
    expect(ok('a,b\n"line1\nline2",5').rows).toEqual([['line1\nline2', '5']]);
  });

  it('handles Windows line endings and a trailing newline', () => {
    expect(ok('a,b\r\n1,2\r\n3,4\r\n').rows).toEqual([['1', '2'], ['3', '4']]);
  });

  it('removes a byte order mark', () => {
    expect(ok('\uFEFFa,b\n1,2').headers).toEqual(['a', 'b']);
  });

  it('detects semicolon and tab delimiters', () => {
    expect(ok('a;b\n1;2').delimiter).toBe(';');
    expect(ok('a\tb\n1\t2').delimiter).toBe('\t');
  });

  it('ignores delimiters inside quotes when detecting', () => {
    const r = ok('"Date, Time";Amount\n1;2');
    expect(r.delimiter).toBe(';');
    expect(r.headers).toEqual(['Date, Time', 'Amount']);
  });

  it('keeps a quote that appears in the middle of an unquoted field', () => {
    expect(ok('a,b\n5" pipe,10').rows).toEqual([['5" pipe', '10']]);
  });

  it('skips blank lines', () => {
    expect(ok('a,b\n\n1,2\n   \n3,4\n').rows).toEqual([['1', '2'], ['3', '4']]);
  });

  it('reports an unterminated quote', () => {
    const r = parseCsv('a,b\n"oops,5');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('quote');
  });

  it('rejects an empty file', () => {
    expect(parseCsv('').ok).toBe(false);
    expect(parseCsv('   \n').ok).toBe(false);
  });

  it('rejects files with too many rows', () => {
    const r = parseCsv('a,b\n' + Array(MAX_RECORDS + 1).fill('1,2').join('\n'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('rows');
  });
});