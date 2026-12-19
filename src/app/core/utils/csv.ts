import { MAX_RECORDS } from './backup';

export type CsvResult =
  | { ok: true; delimiter: string; headers: string[]; rows: string[][] }
  | { ok: false; error: string };

const DELIMITERS = [',', ';', '\t', '|'];

export function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0, '|': 0 };
  let inQuotes = false;
  for (const ch of text.trimStart()) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === '\n' || ch === '\r')) break;
    else if (!inQuotes && ch in counts) counts[ch]++;
  }
  let best = ',';
  for (const d of DELIMITERS) if (counts[d] > counts[best]) best = d;
  return best;
}

export function parseCsv(input: string): CsvResult {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input; 
  const delimiter = detectDelimiter(text);
  const all: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') { field += '"'; i++; } 
      else inQuotes = false;
    } else if (ch === '"' && field === '') {
      inQuotes = true; 
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      all.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) return { ok: false, error: 'A quoted value is missing its closing quote.' };
  if (field !== '' || row.length > 0) { row.push(field); all.push(row); }

  const lines = all.filter(r => !(r.length === 1 && r[0].trim() === ''));
  if (lines.length === 0) return { ok: false, error: 'The file is empty.' };

  const headers = lines[0].map(h => h.trim());
  const rows = lines.slice(1);
  if (rows.length > MAX_RECORDS) return { ok: false, error: `Too many rows (limit ${MAX_RECORDS}).` };

  return { ok: true, delimiter, headers, rows };
}