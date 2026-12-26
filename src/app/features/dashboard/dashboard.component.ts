import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartData } from 'chart.js';
import { AuthService } from '../../core/services/auth.service';
import { CATEGORIES, Expense, NewExpense } from '../../core/models/expense.model';
import { ExpenseModalComponent } from '../../shared/expense-modal.component';
import { BudgetPanelComponent } from './budget-panel.component';
import { ThemeService } from '../../core/services/theme.service';
import { exportExpensesExcel } from '../../core/utils/excel';
import { Chart, ScriptableContext } from 'chart.js';
import { IconComponent } from '../../shared/icon.component';
import { NewIncome } from '../../core/models/income.model';
import { IncomeModalComponent } from '../../shared/income-modal.component';
import { downloadFile } from '../../core/utils/download';
import { BackupFile, MAX_FILE_BYTES, backupFileName, parseBackup } from '../../core/utils/backup';
import { ExpenseStore, Preset, RestoreMode, SortKey } from '../../core/services/expense.store';
import { ImportDialogComponent } from '../../shared/import-dialog.component';
import { parseCsv } from '../../core/utils/csv';
import { CsvImportDialogComponent, CsvImportResult } from '../../shared/csv-import-dialog.component';
import { RecurringPanelComponent } from './recurring-panel.component';
import { RecurringRule } from '../../core/models/recurring.model';
import { RecurringDialogComponent, RuleSubmit } from '../../shared/recurring-dialog.component';


Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
Chart.defaults.color = '#94a3b8';
Chart.defaults.borderColor = 'rgba(148,163,184,.15)';
// const PALETTE = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4', '#a855f7'];
const COLORS: Record<string, string> = {
  Food: '#10b981', Travel: '#0ea5e9', Rent: '#8b5cf6', Shopping: '#f59e0b', Bills: '#ef4444', Other: '#64748b',
};

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export function dayLabel(s: string): string {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [ReactiveFormsModule, BaseChartDirective, CurrencyPipe, DatePipe, ExpenseModalComponent, BudgetPanelComponent, IconComponent, IncomeModalComponent, ImportDialogComponent, CsvImportDialogComponent, RecurringPanelComponent, RecurringDialogComponent ],
  template: `
  <div class="min-h-screen app-bg text-slate-800 dark:text-slate-100 flex">
  <aside class="hidden lg:flex w-64 shrink-0 flex-col gap-6 p-5 sticky top-0 h-screen border-r border-slate-200/70 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 backdrop-blur">
    <div class="flex items-center gap-2 px-2">
      <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 grid place-items-center text-white font-bold">E</div>
      <span class="font-semibold tracking-tight">ExpenseIQ</span>
    </div>
    <nav class="space-y-1">
      <button class="nav-item" (click)="top()"><app-icon name="chart" /> Overview</button>
      <button class="nav-item" (click)="go('budgets')"><app-icon name="wallet" /> Budgets</button>
      <button class="nav-item" (click)="go('data')"><app-icon name="download" /> Backup</button>
      <!-- <button class="nav-item" (click)="go('transactions')"><app-icon name="list" /> Transactions</button> -->
    </nav>
    <div class="mt-auto flex items-center gap-3 p-3 rounded-xl bg-slate-100 dark:bg-slate-800">
      <div class="w-9 h-9 rounded-full bg-indigo-600 text-white grid place-items-center font-semibold">{{ initial() }}</div>
      <div class="min-w-0">
        <p class="text-sm font-medium truncate">{{ firstName() }}</p>
        <p class="text-xs text-slate-500 truncate">{{ auth.user() }}</p>
      </div>
    </div>
  </aside>

  <main class="flex-1 min-w-0 p-4 md:p-8">
  <div class="max-w-6xl mx-auto space-y-6">

      <header class="flex flex-wrap items-center justify-between gap-4 animate-fade-up">
  <div>
    <h1 class="text-2xl font-semibold tracking-tight">{{ greeting() }}, {{ firstName() }}</h1>
    <p class="text-sm text-slate-500">Here's your spending overview</p>
  </div>
  <div class="flex items-center gap-2">
    <button class="icon-btn" (click)="theme.toggle()" aria-label="Toggle theme">
      <app-icon [name]="theme.dark() ? 'sun' : 'moon'" />
    </button>
    <button class="icon-btn" (click)="exportExcel()" [disabled]="!count()" aria-label="Export to Excel" title="Export to Excel">
      <app-icon name="download" />
    </button>
    <button class="icon-btn" (click)="logout()" aria-label="Logout" title="Logout"><app-icon name="logout" /></button>
    <button class="icon-btn flex items-center gap-1.5 text-sm px-3" (click)="showIncomeModal.set(true)">
      <app-icon name="plus" /> Add income
    </button>
    <button class="btn-primary flex items-center gap-1.5" (click)="openAdd()"><app-icon name="plus" /> Add expense</button>
  </div>
</header>

<section class="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
  <div class="card animate-fade-up bg-gradient-to-br from-indigo-600 to-violet-600 text-white border-transparent">
    <p class="text-sm text-indigo-100">Total spent</p>
    <p class="text-3xl font-semibold mt-1">{{ store.total() | currency:'INR':'symbol':'1.0-0' }}</p>
  </div>
  <div class="card animate-fade-up" style="animation-delay:.05s">
    <p class="text-sm text-slate-500">Transactions</p>
    <p class="text-3xl font-semibold mt-1">{{ count() }}</p>
  </div>
  <div class="card animate-fade-up" style="animation-delay:.1s">
    <p class="text-sm text-slate-500">Top category</p>
    <p class="text-3xl font-semibold mt-1 flex items-center gap-2">
      <span class="w-2.5 h-2.5 rounded-full" [style.background]="dot(topCategory())"></span>{{ topCategory() }}
    </p>
  </div>
  <div class="card animate-fade-up" style="animation-delay:.15s">
    <p class="text-sm text-slate-500">vs last month <span class="text-xs">({{ comparisonLabel() }})</span></p>
    @if (store.monthComparison(); as c) {
      @if (c.delta !== null) {
        <p class="text-3xl font-semibold mt-1" [class]="deltaClass(c.delta!)">
          {{ c.delta! > 0 ? '▲ ' : c.delta! < 0 ? '▼ ' : '' }}{{ abs(c.delta!) }}%
        </p>
        <p class="text-xs text-slate-500 mt-1">
          {{ c.current | currency:'INR':'symbol':'1.0-0' }} vs {{ c.previous | currency:'INR':'symbol':'1.0-0' }} last month
        </p>
      } @else {
        <p class="text-3xl font-semibold mt-1 text-slate-400">-</p>
        <p class="text-xs text-slate-500 mt-1">No spending last month to compare</p>
      }
    }
  </div>
</section>

      <!-- Income summary -->
      <section class="grid sm:grid-cols-3 gap-4">
        <div class="card animate-fade-up">
          <p class="text-sm text-slate-500">Income <span class="text-xs">({{ periodLabel() }})</span></p>
          <p class="text-3xl font-semibold mt-1 text-emerald-600 dark:text-emerald-400">
            {{ store.totalIncome() | currency:'INR':'symbol':'1.0-0' }}
          </p>
        </div>

        <div class="card animate-fade-up" style="animation-delay:.05s">
          <p class="text-sm text-slate-500">Net balance <span class="text-xs">({{ periodLabel() }})</span></p>
          <p class="text-3xl font-semibold mt-1"
            [class]="store.netBalance() < 0 ? 'text-red-500' : 'text-slate-800 dark:text-slate-100'">
            {{ store.netBalance() | currency:'INR':'symbol':'1.0-0' }}
          </p>
        </div>

        <div class="card animate-fade-up" style="animation-delay:.1s">
          <p class="text-sm text-slate-500">Savings rate</p>
          @if (store.savingsRate() !== null) {
            <p class="text-3xl font-semibold mt-1"
              [class]="store.savingsRate()! < 0 ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'">
              {{ store.savingsRate() }}%
            </p>
          } @else {
            <p class="text-3xl font-semibold mt-1 text-slate-400">-</p>
          }
        </div>
      </section>

      <!-- Filters -->
<section class="card space-y-4">
  <div class="flex flex-wrap items-center gap-3">
    <input [formControl]="search" placeholder="Search title or note..." class="field flex-1 min-w-[200px]" />
    <select class="field w-auto" (change)="store.setFilter({ category: $any($event.target).value })">
      <option value="All" [selected]="store.filters().category === 'All'">All categories</option>
      @for (c of categories; track c) {
        <option [value]="c" [selected]="store.filters().category === c">{{ c }}</option>
      }
    </select>
    <select class="field w-auto" (change)="store.setFilter({ month: $any($event.target).value })">
      <option value="" [selected]="!store.filters().month">All months</option>
      @for (m of store.months(); track m) {
        <option [value]="m" [selected]="store.filters().month === m">{{ monthLabel(m) }}</option>
      }
    </select>
    @if (filtersActive()) {
      <button (click)="resetFilters()" class="text-sm text-indigo-600 px-2">Reset filters</button>
    }
  </div>

  <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-4 border-t border-slate-200 dark:border-slate-700">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
      <label class="flex items-center gap-2 text-sm text-slate-500">
        From
        <input type="date" class="field w-auto dark:[color-scheme:dark]"
               [value]="store.filters().from" [max]="store.filters().to || null"
               (change)="store.setFilter({ from: $any($event.target).value })" />
      </label>
      <label class="flex items-center gap-2 text-sm text-slate-500">
        To
        <input type="date" class="field w-auto dark:[color-scheme:dark]"
               [value]="store.filters().to" [min]="store.filters().from || null"
               (change)="store.setFilter({ to: $any($event.target).value })" />
      </label>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      @for (p of presets; track p.key) {
        <button type="button" (click)="store.setPreset(p.key)"
                class="px-3 py-1.5 rounded-full border text-xs font-medium transition"
                [class]="chip(p.key)" [attr.aria-pressed]="isPreset(p.key)">
          {{ p.label }}
        </button>
      }
    </div>
  </div>
</section>

      <!-- Charts -->
      <section class="grid lg:grid-cols-2 gap-6">
        <div class="card">
          <h2 class="font-semibold mb-2">By category</h2>
          @if (store.filtered().length) {
            <div class="h-72"><canvas baseChart [data]="doughnut()" [options]="doughnutOpts" type="doughnut"></canvas></div>
          } @else { <p class="h-64 flex items-center justify-center text-slate-400">No data to chart</p> }
        </div>
        <div class="card">
          <h2 class="font-semibold mb-2">Income vs expenses</h2>
          @if (store.chartMonths().length) {
            <div class="h-72"><canvas baseChart [data]="trend()" [options]="lineOpts" type="line"></canvas></div>
          } @else { <p class="h-64 flex items-center justify-center text-slate-400">No data to chart</p> }
        </div>
      </section>

      <div id="budgets"><app-budget-panel /></div>

      <app-recurring-panel (add)="openRuleDialog(null)" (edit)="openRuleDialog($event)" />

      <!-- Income list -->
      <section class="card">
        <div class="flex items-center justify-between mb-2">
          <h2 class="font-semibold">
            Income <span class="text-xs font-normal text-slate-500">({{ periodLabel() }})</span>
          </h2>
          <button class="text-sm text-indigo-600" (click)="showIncomeModal.set(true)">+ Add</button>
        </div>

        <div class="max-h-64 overflow-y-auto divide-y dark:divide-slate-700">
          @for (i of store.incomeList(); track i.id) {
            <div class="flex items-center justify-between py-2 text-sm">
              <div class="min-w-0">
                <p class="font-medium truncate">
                  {{ i.source }}
                  @if (i.recurringId) {
                    <span class="ml-1 text-xs text-indigo-500" title="Created by a recurring rule" aria-label="Recurring">↻</span>
                  }
                </p>
                <p class="text-xs text-slate-500">
                  {{ i.date | date:'dd MMM yyyy' }}@if (i.note) { · {{ i.note }} }
                </p>
              </div>
              <div class="flex items-center gap-4 shrink-0">
                <span class="font-semibold text-emerald-600 dark:text-emerald-400">
                  +{{ i.amount | currency:'INR':'symbol':'1.0-2' }}
                </span>
                <button (click)="store.removeIncome(i.id)" class="text-red-500" aria-label="Delete income">Delete</button>
              </div>
            </div>
          } @empty {
            <p class="py-6 text-center text-slate-400 text-sm">No income recorded for this period.</p>
          }
        </div>
      </section>

      <!-- Table -->
      <section id="transactions" class="card overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="text-left text-xs uppercase tracking-wide text-slate-500 border-b dark:border-slate-700">
            <tr>
              <th class="py-2 cursor-pointer select-none" (click)="store.toggleSort('title')">Title {{ arrow('title') }}</th>
              <th>Category</th>
              <th class="cursor-pointer select-none" (click)="store.toggleSort('date')">Date {{ arrow('date') }}</th>
              <th class="text-right cursor-pointer select-none" (click)="store.toggleSort('amount')">Amount {{ arrow('amount') }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody class="divide-y dark:divide-slate-700">
            @for (e of store.pageItems(); track e.id) {
              <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                <td class="py-2">
                  <p class="font-medium">
                    {{ e.title }}
                    @if (e.recurringId) {
                      <span class="ml-1 text-xs text-indigo-500" title="Created by a recurring rule" aria-label="Recurring">↻</span>
                    }
                  </p>
                  @if (e.note) { <p class="text-xs text-slate-500">{{ e.note }}</p> }
                </td>
                <td>
                  <span class="px-2.5 py-0.5 rounded-full text-xs font-medium" [class]="badge(e.category)">{{ e.category }}</span>
                </td>
                <td>{{ e.date | date:'dd MMM yyyy' }}</td>
                <td class="text-right font-semibold">{{ e.amount | currency:'INR':'symbol':'1.0-2' }}</td>
                <td class="text-right whitespace-nowrap">
                  <button (click)="openEdit(e)" class="text-indigo-600 mr-3">Edit</button>
                  <button (click)="store.remove(e.id)" class="text-red-500">Delete</button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="py-10 text-center text-slate-400">
                  @if (!store.months().length) {
                    No expenses yet.
                    <button class="text-indigo-600 underline" (click)="store.seed()">Load sample data</button>
                  } @else { No expenses match your filters. }
                </td>
              </tr>
            }
          </tbody>
        </table>

        @if (store.totalPages() > 1) {
          <div class="flex items-center justify-between pt-3 text-sm">
            <span class="text-slate-500">{{ store.sorted().length }} results</span>
            <div class="flex items-center gap-3">
              <button (click)="store.setPage(store.currentPage() - 1)" [disabled]="store.currentPage() === 1"
                      class="px-3 py-1 border rounded disabled:opacity-40 dark:border-slate-600">Prev</button>
              <span>Page {{ store.currentPage() }} / {{ store.totalPages() }}</span>
              <button (click)="store.setPage(store.currentPage() + 1)" [disabled]="store.currentPage() === store.totalPages()"
                      class="px-3 py-1 border rounded disabled:opacity-40 dark:border-slate-600">Next</button>
            </div>
          </div>
        }
      </section>

      <!-- Backup -->
      <section id="data" class="card">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 class="font-semibold">Backup and restore</h2>
            <p class="text-sm text-slate-500">Your data is stored in this browser only. Download a backup file to keep it safe.</p>
          </div>
          <div class="flex flex-wrap gap-3">
            <input #fileInput type="file" accept=".json,application/json" class="hidden" (change)="onFileChosen($event)" />
            <button class="icon-btn px-3 text-sm" (click)="fileInput.click()">Import backup</button>
            <button class="btn-primary flex items-center gap-1.5" (click)="exportBackup()" [disabled]="!store.hasData()">
              <app-icon name="download" /> Export backup
            </button>
          </div>
        </div>
      </section>

      <!-- CSV import -->
      <section class="card">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 class="font-semibold">Import from a bank statement or spreadsheet</h2>
            <p class="text-sm text-slate-500">Choose a .csv file. You will check the columns and see a preview before anything is added.</p>
          </div>
          <div>
            <input #csvInput type="file" accept=".csv,text/csv" class="hidden" (change)="onCsvChosen($event)" />
            <button class="btn-primary" (click)="csvInput.click()">Import CSV</button>
          </div>
        </div>
      </section>
     </div>
  </main>
</div>

  @if (showModal()) {
    <app-expense-modal [expense]="editing()" (saved)="onSave($event)" (closed)="showModal.set(false)" />
  }

  @if (showIncomeModal()) {
    <app-income-modal (saved)="onSaveIncome($event)" (closed)="showIncomeModal.set(false)" />
  }

  @if (pendingBackup() || importErrors()) {
    <app-import-dialog
      [backup]="pendingBackup()" [errors]="importErrors() ?? []" [fileName]="pendingName()"
      [preview]="preview()" [hasData]="store.hasData()"
      (confirmed)="confirmImport($event)" (closed)="closeImport()" />
  }

  @if (csvData(); as d) {
    <app-csv-import-dialog
      [fileName]="d.fileName" [headers]="d.headers" [rows]="d.rows"
      [existingExpenses]="csvExisting().expenses" [existingIncomes]="csvExisting().incomes"
      (confirmed)="confirmCsv($event)" (closed)="csvData.set(null)" />
  }

  @if (ruleDialog(); as d) {
    <app-recurring-dialog [rule]="d.rule" (saved)="onRuleSaved($event)" (closed)="ruleDialog.set(null)" />
  }

  @if (store.lastDeleted(); as d) {
    <div class="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-800 text-white rounded-lg shadow-lg px-4 py-3 flex items-center gap-4 text-sm">
      <span>Deleted "{{ d.title }}"</span>
      <button (click)="store.undo()" class="text-indigo-300 font-semibold">Undo</button>
    </div>
  }
  
  @if (notice(); as n) {
    <div class="fixed bottom-20 left-1/2 -translate-x-1/2 bg-slate-800 text-white rounded-lg shadow-lg px-4 py-3 text-sm" role="status">
      {{ n }}
    </div>
  }`,

  
})
export class DashboardComponent implements OnInit {
  store = inject(ExpenseStore);
  auth = inject(AuthService);
  private router = inject(Router);

  categories = CATEGORIES;
  monthLabel = monthLabel;

  showModal = signal(false);
  showIncomeModal = signal(false);
  editing = signal<Expense | null>(null);

  search = new FormControl('', { nonNullable: true });

  theme = inject(ThemeService);
  abs = Math.abs;

  firstName = computed(() => {
    const n = (this.auth.user() ?? '').split('@')[0].split(/[._\d]/)[0];
    return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'there';
    });

    initial = computed(() => this.firstName().charAt(0).toUpperCase());
    greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

    private badges: Record<string, string> = {
  Food: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  Travel: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  Rent: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  Shopping: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  Bills: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  Other: 'bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300',
};
badge(c: string) { return this.badges[c] ?? this.badges['Other']; }
dot(c: string) { return COLORS[c] ?? '#94a3b8'; }
top() { window.scrollTo({ top: 0, behavior: 'smooth' }); }
go(id: string) { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }


   exportExcel() { exportExpensesExcel(this.store.sorted()); }

  count = computed(() => this.store.filtered().length);
  topCategory = computed(() => {
    const entries = Object.entries(this.store.byCategory());
    return entries.length ? entries.sort((a, b) => b[1] - a[1])[0][0] : '-';
  });

  periodLabel = computed(() => {
    const { month, from, to } = this.store.filters();
    if (month) return monthLabel(month);
    if (from || to) return `${from ? dayLabel(from) : 'start'} to ${to ? dayLabel(to) : 'today'}`;
    return 'all time';
  });

  comparisonLabel = computed(() => {
    const c = this.store.monthComparison();
    const month = new Date().toLocaleDateString('en-IN', { month: 'short' });
    return `1–${c.day} ${month}`;
  });

  deltaClass(d: number): string {
    return d > 0 ? 'text-red-500' : d < 0 ? 'text-emerald-500' : 'text-slate-500 dark:text-slate-300';
  }

  presets: { key: Preset; label: string }[] = [
    { key: 'thisMonth', label: 'This month' },
    { key: 'last30', label: 'Last 30 days' },
    { key: 'thisYear', label: 'This year' },
  ];

  isPreset(p: Preset): boolean {
    const { from, to, month } = this.store.filters();
    if (month) return false;
    const r = this.store.presetRange(p);
    return from === r.from && to === r.to;
  }

  chip(p: Preset): string {
    return this.isPreset(p)
      ? 'bg-indigo-600 text-white border-indigo-600'
      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800';
  }

  filtersActive = computed(() => {
    const f = this.store.filters();
    return !!f.search || f.category !== 'All' || !!f.month || !!f.from || !!f.to;
  });

  doughnut = computed<ChartData<'doughnut'>>(() => {
  const labels = Object.keys(this.store.byCategory());
  return {
    labels,
    datasets: [{ data: Object.values(this.store.byCategory()), backgroundColor: labels.map(l => COLORS[l]), borderWidth: 0, hoverOffset: 6 }],
  };
});

  trend = computed<ChartData<'line'>>(() => {
  const months = this.store.chartMonths();
  const spent = this.store.byMonth();
  const earned = this.store.incomeByMonth();
  return {
    labels: months.map(monthLabel),
    datasets: [
      {
        label: 'Expenses',
        data: months.map(m => spent[m] ?? 0),
        borderColor: '#6366f1',
        borderWidth: 2.5,
        tension: 0.35,
        fill: true,
        pointRadius: 3,
        pointHoverRadius: 6,
        pointBackgroundColor: '#6366f1',
        backgroundColor: (c: ScriptableContext<'line'>) => {
          const { ctx, chartArea } = c.chart;
          if (!chartArea) return 'rgba(99,102,241,.2)';
          const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          g.addColorStop(0, 'rgba(99,102,241,.35)');
          g.addColorStop(1, 'rgba(99,102,241,0)');
          return g;
        },
      },
      {
        label: 'Income',
        data: months.map(m => earned[m] ?? 0),
        borderColor: '#10b981',
        borderWidth: 2.5,
        tension: 0.35,
        fill: false,
        pointRadius: 3,
        pointHoverRadius: 6,
        pointBackgroundColor: '#10b981',
      },
    ],
  };
});

  doughnutOpts: ChartConfiguration<'doughnut'>['options'] = {
  responsive: true, maintainAspectRatio: false, cutout: '70%',
  plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 18 } } },
};

  lineOpts: ChartConfiguration<'line'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { top: 4, right: 12, bottom: 4, left: 4 } },
    plugins: {
      legend: {
        display: true,
        position: 'top',
        align: 'end',
        labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 20 },
      },
    },
    scales: {
      x: { offset: true, grid: { display: false }, ticks: { padding: 8 } },
      y: {
        beginAtZero: true,
        border: { display: false },
        ticks: {
          maxTicksLimit: 6,
          padding: 10,
          callback: (v) => (Number(v) >= 1000 ? Number(v) / 1000 + 'k' : String(v)),
        },
      },
    },
  };



  constructor() {
    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(v => this.store.setFilter({ search: v }));
  }

  arrow(k: SortKey) {
    const s = this.store.sort();
    return s.key === k ? (s.dir === 'asc' ? '▲' : '▼') : '';
  }

  resetFilters() {
    this.search.setValue('', { emitEvent: false });
    this.store.resetFilters();
  }

  openAdd() { this.editing.set(null); this.showModal.set(true); }
  openEdit(e: Expense) { this.editing.set(e); this.showModal.set(true); }

  onSave(data: NewExpense) {
    const e = this.editing();
    if (e) this.store.update(e.id, data);
    else this.store.add(data);
    this.showModal.set(false);
  }

  onSaveIncome(data: NewIncome) {
    this.store.addIncome(data);
    this.showIncomeModal.set(false);
  }

  notice = signal<string | null>(null);
  private noticeTimer?: ReturnType<typeof setTimeout>;

  showNotice(msg: string) {
    this.notice.set(msg);
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => this.notice.set(null), 4500);
  }

  exportBackup() {
    const data = this.store.exportData();
    downloadFile(JSON.stringify(data, null, 2), backupFileName(), 'application/json');
    this.showNotice(`Backup downloaded: ${data.expenses.length} expenses, ${data.incomes.length} incomes, ${data.recurring.length} recurring rules.`);
  }

  importErrors = signal<string[] | null>(null);
  pendingBackup = signal<BackupFile | null>(null);
  pendingName = signal('');

  preview = computed(() => {
    const b = this.pendingBackup();
    return b ? this.store.previewMerge(b) : null;
  });

  async onFileChosen(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // lets the same file be chosen again
    this.importErrors.set(null);
    this.pendingBackup.set(null);
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      this.importErrors.set(['The file is larger than 5 MB.']);
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      this.importErrors.set(['The file could not be read.']);
      return;
    }
    const result = parseBackup(text);
    if (!result.ok) {
      this.importErrors.set(result.errors);
      return;
    }
    this.pendingName.set(file.name);
    this.pendingBackup.set(result.data);
  }

  confirmImport(mode: RestoreMode) {
    const data = this.pendingBackup();
    if (!data) return;
    const rules = mode === 'merge' ? (this.preview()?.newRules ?? 0) : data.recurring.length;
    const r = this.store.restore(data, mode);
    const due = this.store.applyDueRecurring();
    this.closeImport();
    const message = mode === 'replace'
      ? `Restored ${r.expenses} expenses, ${r.incomes} incomes and ${rules} recurring rules.`
      : `Added ${r.expenses} new expenses, ${r.incomes} new incomes and ${rules} new recurring rules.`;
    this.showNotice(due > 0
      ? `${message} ${due} recurring ${due === 1 ? 'entry' : 'entries'} came due and were added.`
      : message);
  }

  closeImport() {
    this.pendingBackup.set(null);
    this.importErrors.set(null);
  }

  csvData = signal<{ fileName: string; headers: string[]; rows: string[][] } | null>(null);
  csvExisting = computed(() => this.store.exportData());

  async onCsvChosen(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // lets the same file be chosen again
    this.importErrors.set(null);
    this.pendingBackup.set(null);
    this.csvData.set(null);
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      this.importErrors.set(['The file is larger than 5 MB.']);
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      this.importErrors.set(['The file could not be read.']);
      return;
    }
    if (/^\s*[{[]/.test(text)) {
      this.importErrors.set(['This looks like a backup file. Use Import backup instead.']);
      return;
    }
    const parsed = parseCsv(text);
    if (!parsed.ok) {
      this.importErrors.set([parsed.error]);
      return;
    }
    this.csvData.set({ fileName: file.name, headers: parsed.headers, rows: parsed.rows });
  }

  confirmCsv(result: CsvImportResult) {
    this.store.addImported(result.expenses, result.incomes);
    this.csvData.set(null);
    this.showNotice(`Imported ${result.expenses.length} expenses and ${result.incomes.length} incomes from the CSV file.`);
  }

  ngOnInit() {
    this.onRecurringApplied(this.store.applyDueRecurring());
  }

  onRecurringApplied(count: number) {
    if (count > 0) this.showNotice(`Added ${count} recurring ${count === 1 ? 'entry' : 'entries'}.`);
  }

  ruleDialog = signal<{ rule: RecurringRule | null } | null>(null);

openRuleDialog(rule: RecurringRule | null) {
  this.ruleDialog.set({ rule });
}

onRuleSaved(submit: RuleSubmit) {
  const dialog = this.ruleDialog();
  if (!dialog) return;
  if (dialog.rule) {
    this.store.updateRule(dialog.rule.id, submit.value);
    this.showNotice('Recurring rule updated.');
  } else {
    this.store.addRule(submit.value, submit.mode);
    const created = this.store.applyDueRecurring();
    this.showNotice(created > 0
      ? `Rule added. ${created} past ${created === 1 ? 'entry' : 'entries'} created.`
      : 'Rule added.');
  }
  this.ruleDialog.set(null);
}

  logout() { this.auth.logout(); this.router.navigate(['/login']); }
}