import { Component, computed, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { BackupFile } from '../core/utils/backup';
import { RestoreMode } from '../core/services/expense.store';

@Component({
  selector: 'app-import-dialog',
  standalone: true,
  imports: [DatePipe],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" (click)="closed.emit()">
    <div (click)="$event.stopPropagation()"
         class="card w-full max-w-lg space-y-4 text-slate-800 dark:text-slate-100 max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900"
         role="dialog" aria-modal="true">

      @if (backup(); as b) {
        <h2 class="text-lg font-semibold">Import backup</h2>
        <p class="text-sm text-slate-500 break-all">{{ fileName() }}</p>

        <div class="rounded-lg bg-slate-100 dark:bg-slate-800 p-3 text-sm space-y-1">
          <p><strong>{{ b.expenses.length }}</strong> expenses, <strong>{{ b.incomes.length }}</strong> incomes,
             <strong>{{ budgetCount() }}</strong> budgets, <strong>{{ b.recurring.length }}</strong> recurring rules</p>
          @if (range(); as r) {
            <p class="text-slate-500">Dates from {{ r.from | date:'d MMM yyyy' }} to {{ r.to | date:'d MMM yyyy' }}</p>
          }
        </div>

        <div class="space-y-2">
          <label class="flex gap-3 p-3 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
            <input type="radio" name="mode" class="mt-1" [checked]="mode() === 'merge'" (change)="mode.set('merge')" />
            <span>
              <span class="font-medium block">Merge (recommended)</span>
              <span class="text-sm text-slate-500 block">Adds records that are not already here. Your current data stays as it is.</span>
              @if (mode() === 'merge' && preview(); as p) {
                @if (p.newExpenses + p.newIncomes + p.newRules > 0) {
                  <span class="text-sm text-indigo-600 block mt-1">
                    Will add {{ p.newExpenses }} expenses, {{ p.newIncomes }} incomes and {{ p.newRules }} recurring rules. The rest already exist.
                  </span>
                } @else {
                  <span class="text-sm text-amber-600 block mt-1">Nothing new to add. Everything in this file is already here.</span>
                }
              }
            </span>
          </label>

          <label class="flex gap-3 p-3 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
            <input type="radio" name="mode" class="mt-1" [checked]="mode() === 'replace'" (change)="mode.set('replace')" />
            <span>
              <span class="font-medium block">Replace everything</span>
              <span class="text-sm text-slate-500 block">Removes what is here now and uses only the contents of this file.</span>
            </span>
          </label>
        </div>

        @if (mode() === 'replace' && hasData()) {
          <div class="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-sm space-y-2">
            <p class="text-red-700 dark:text-red-300">
              Your current expenses, income and budgets will be deleted. If you might need them, export a backup first.
            </p>
            <label class="flex items-center gap-2">
              <input type="checkbox" (change)="understood.set($any($event.target).checked)" />
              I understand my current data will be replaced
            </label>
          </div>
        }

        <div class="flex justify-end gap-3 pt-2">
          <button type="button" class="px-4 py-2 text-slate-500" (click)="closed.emit()">Cancel</button>
          <button class="btn-primary" [disabled]="!canConfirm()" (click)="confirmed.emit(mode())">
            {{ mode() === 'merge' ? 'Merge' : 'Replace all data' }}
          </button>
        </div>
      } @else {
        <h2 class="text-lg font-semibold text-red-500">This file can't be imported</h2>
        <p class="text-sm text-slate-500">Nothing was changed. Fix these problems and try again:</p>
        <ul class="list-disc pl-5 text-sm space-y-1">
          @for (e of errors(); track $index) { <li>{{ e }}</li> }
        </ul>
        <div class="flex justify-end pt-2">
          <button class="btn-primary" (click)="closed.emit()">Close</button>
        </div>
      }
    </div>
  </div>`,
})
export class ImportDialogComponent {
  backup = input<BackupFile | null>(null);
  errors = input<string[]>([]);
  fileName = input('');
  preview = input<{ newExpenses: number; newIncomes: number; newRules: number } | null>(null);
  hasData = input(false);

  confirmed = output<RestoreMode>();
  closed = output<void>();

  mode = signal<RestoreMode>('merge');
  understood = signal(false);

  budgetCount = computed(() => Object.keys(this.backup()?.budgets ?? {}).length);

  range = computed(() => {
    const b = this.backup();
    if (!b) return null;
    const dates = [...b.expenses.map(e => e.date), ...b.incomes.map(i => i.date)].sort();
    return dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null;
  });

  canConfirm = computed(() => {
    if (this.mode() === 'merge') {
      const p = this.preview();
      return !!p && p.newExpenses + p.newIncomes + p.newRules > 0;
    }
    return !this.hasData() || this.understood();
  });
}