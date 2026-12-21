import { Component, OnInit, computed, input, output, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Expense } from '../core/models/expense.model';
import { Income } from '../core/models/income.model';
import { ColumnMapping, DateOrder, detectDateOrder, suggestMapping } from '../core/utils/csv-import';
import {
  SignMode, convertRows, splitDuplicates, suggestSignMode, summarizeItems, toRecords, validateMapping,
} from '../core/utils/csv-convert';

export interface CsvImportResult { expenses: Expense[]; incomes: Income[]; }

const PREVIEW_ROWS = 8;
const PROBLEM_ROWS = 8;

@Component({
  selector: 'app-csv-import-dialog',
  standalone: true,
  imports: [CurrencyPipe, DatePipe],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" (click)="closed.emit()">
    <div (click)="$event.stopPropagation()"
         class="card w-full max-w-3xl space-y-5 text-slate-800 dark:text-slate-100 max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900"
         role="dialog" aria-modal="true" aria-labelledby="csv-title">

      <div>
        <h2 id="csv-title" class="text-lg font-semibold">Import from CSV</h2>
        <p class="text-sm text-slate-500 break-all">{{ fileName() }} · {{ rows().length }} rows</p>
      </div>

      <section class="space-y-2">
        <h3 class="text-sm font-semibold">1. Check the columns</h3>
        <div class="grid sm:grid-cols-2 gap-3">
          @for (f of fields; track f.key) {
            <label class="text-sm space-y-1 block">
              <span class="text-slate-500">{{ f.label }}</span>
              <select class="field" (change)="setColumn(f.key, +$any($event.target).value)">
                <option value="-1" [selected]="mapping()[f.key] === -1">None</option>
                @for (c of columns(); track c.index) {
                  <option [value]="c.index" [selected]="mapping()[f.key] === c.index">{{ c.label }}</option>
                }
              </select>
            </label>
          }
        </div>
        <p class="text-xs text-slate-500">
          Use Amount for one column of numbers, or Debit and Credit when the file has separate columns for money out and money in.
        </p>
      </section>

      <section class="space-y-2">
        <h3 class="text-sm font-semibold">2. How to read the values</h3>
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="text-sm space-y-1 block">
            <span class="text-slate-500">Date format</span>
            <select class="field" (change)="dateOrder.set($any($event.target).value)">
              <option value="dmy" [selected]="dateOrder() === 'dmy'">Day first (19/12/2026)</option>
              <option value="mdy" [selected]="dateOrder() === 'mdy'">Month first (12/19/2026)</option>
            </select>
          </label>

          @if (usesSingleAmount()) {
            <label class="text-sm space-y-1 block">
              <span class="text-slate-500">What the Amount column means</span>
              <select class="field" (change)="signMode.set($any($event.target).value)">
                @for (m of signModes; track m.value) {
                  <option [value]="m.value" [selected]="signMode() === m.value">{{ m.label }}</option>
                }
              </select>
            </label>
          }
        </div>
        @if (orderAmbiguous()) {
          <p class="text-xs text-amber-600">
            Dates like 03/04/2026 can mean 3 April or 4 March. Check the preview and switch the date format if it looks wrong.
          </p>
        }
      </section>

      <section class="space-y-3">
        <h3 class="text-sm font-semibold">3. Preview</h3>

        @if (mapErrors().length) {
          <ul class="list-disc pl-5 text-sm text-amber-600 space-y-1">
            @for (e of mapErrors(); track e) { <li>{{ e }}</li> }
          </ul>
        }

        @if (result(); as r) {
          <div class="rounded-lg bg-slate-100 dark:bg-slate-800 p-3 text-sm space-y-1">
            <p>
              <strong>{{ r.summary.expenses }}</strong> expenses ({{ r.summary.expenseTotal | currency:'INR':'symbol':'1.0-2' }})
              and <strong>{{ r.summary.incomes }}</strong> incomes ({{ r.summary.incomeTotal | currency:'INR':'symbol':'1.0-2' }}) will be added
              @if (r.fresh.length) {
                <span class="text-slate-500">· {{ r.summary.from | date:'d MMM yyyy' }} to {{ r.summary.to | date:'d MMM yyyy' }}</span>
              }
            </p>
            @if (r.duplicates.length) {
              <p class="text-slate-500">{{ r.duplicates.length }} rows already exist here and will be skipped.</p>
            }
            @if (r.problems.length) {
              <p class="text-amber-600">{{ r.problems.length }} rows have problems and will be skipped.</p>
            }
          </div>

          @if (r.fresh.length) {
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead class="text-left text-xs uppercase tracking-wide text-slate-500 border-b dark:border-slate-700">
                  <tr><th class="py-2">Date</th><th>Description</th><th>Category</th><th class="text-right">Amount</th></tr>
                </thead>
                <tbody class="divide-y dark:divide-slate-700">
                  @for (it of preview(); track it.row) {
                    <tr>
                      <td class="py-2 pr-3 whitespace-nowrap">{{ it.date | date:'d MMM yyyy' }}</td>
                      <td class="pr-3 max-w-[16rem] truncate">{{ it.text }}</td>
                      <td class="pr-3 text-slate-500">{{ it.kind === 'expense' ? it.category : 'Income' }}</td>
                      <td class="text-right font-medium whitespace-nowrap"
                          [class]="it.kind === 'expense' ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'">
                        {{ it.kind === 'expense' ? '-' : '+' }}{{ it.amount | currency:'INR':'symbol':'1.0-2' }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (r.fresh.length > preview().length) {
              <p class="text-xs text-slate-500">...and {{ r.fresh.length - preview().length }} more</p>
            }
          } @else {
            <p class="text-sm text-slate-500">Nothing new to import with these settings.</p>
          }

          @if (r.problems.length) {
            <div class="rounded-lg border border-amber-300 dark:border-amber-900 p-3 text-sm space-y-1">
              <p class="font-medium text-amber-700 dark:text-amber-400">Skipped rows</p>
              <ul class="space-y-0.5">
                @for (p of problemList(); track p.row) { <li>Row {{ p.row }}: {{ p.message }}</li> }
              </ul>
              @if (r.problems.length > problemList().length) {
                <p class="text-xs text-slate-500">...and {{ r.problems.length - problemList().length }} more</p>
              }
            </div>
          }
        }
      </section>

      <div class="flex justify-end gap-3 pt-1">
        <button type="button" class="px-4 py-2 text-slate-500" (click)="closed.emit()">Cancel</button>
        <button class="btn-primary" [disabled]="importCount() === 0" (click)="confirm()">
          Import {{ importCount() }} records
        </button>
      </div>
    </div>
  </div>`,
})
export class CsvImportDialogComponent implements OnInit {
  fileName = input('');
  headers = input<string[]>([]);
  rows = input<string[][]>([]);
  existingExpenses = input<Expense[]>([]);
  existingIncomes = input<Income[]>([]);

  confirmed = output<CsvImportResult>();
  closed = output<void>();

  mapping = signal<ColumnMapping>({ date: -1, description: -1, amount: -1, debit: -1, credit: -1, category: -1 });
  dateOrder = signal<DateOrder>('dmy');
  orderAmbiguous = signal(false);
  signMode = signal<SignMode>('negative-expense');

  fields: { key: keyof ColumnMapping; label: string }[] = [
    { key: 'date', label: 'Date (required)' },
    { key: 'description', label: 'Description' },
    { key: 'amount', label: 'Amount' },
    { key: 'debit', label: 'Debit (money out)' },
    { key: 'credit', label: 'Credit (money in)' },
    { key: 'category', label: 'Category' },
  ];

  signModes: { value: SignMode; label: string }[] = [
    { value: 'negative-expense', label: 'Negative = spending, positive = income (bank statement)' },
    { value: 'positive-expense', label: 'Positive = spending, negative = income' },
    { value: 'all-expense', label: 'Every row is spending' },
  ];

  columns = computed(() =>
    this.headers().map((h, i) => ({ index: i, label: `${i + 1}. ${h.trim() || 'Column ' + (i + 1)}` })));

  mapErrors = computed(() => validateMapping(this.mapping()));

  usesSingleAmount = computed(() => {
    const m = this.mapping();
    return m.amount >= 0 && m.debit < 0 && m.credit < 0;
  });

  result = computed(() => {
    if (this.mapErrors().length) return null;
    const converted = convertRows(this.rows(), {
      mapping: this.mapping(), dateOrder: this.dateOrder(), signMode: this.signMode(),
    });
    const parts = splitDuplicates(converted.items, this.existingExpenses(), this.existingIncomes());
    return {
      problems: converted.problems,
      fresh: parts.fresh,
      duplicates: parts.duplicates,
      summary: summarizeItems(parts.fresh),
    };
  });

  preview = computed(() => this.result()?.fresh.slice(0, PREVIEW_ROWS) ?? []);
  problemList = computed(() => this.result()?.problems.slice(0, PROBLEM_ROWS) ?? []);
  importCount = computed(() => this.result()?.fresh.length ?? 0);

  ngOnInit() {
    const m = suggestMapping(this.headers());
    this.mapping.set(m);
    this.detectOrder(m);
    this.signMode.set(suggestSignMode(this.rows(), m));
  }

  setColumn(field: keyof ColumnMapping, index: number) {
    const next: ColumnMapping = { ...this.mapping(), [field]: index };
    this.mapping.set(next);
    if (field === 'date') this.detectOrder(next);
    if (field === 'amount') this.signMode.set(suggestSignMode(this.rows(), next));
  }

  confirm() {
    const r = this.result();
    if (!r || r.fresh.length === 0) return;
    this.confirmed.emit(toRecords(r.fresh));
  }

  private detectOrder(m: ColumnMapping) {
    if (m.date < 0) return;
    const found = detectDateOrder(this.rows().map(r => r[m.date] ?? ''));
    this.dateOrder.set(found.order);
    this.orderAmbiguous.set(found.ambiguous);
  }
}