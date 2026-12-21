import { Component, computed, inject, output, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ExpenseStore, toDateStr } from '../../core/services/expense.store';
import { NewRecurringRule, RecurringRule } from '../../core/models/recurring.model';
import { describeSchedule, nextOccurrence, ruleStatus, sortRules } from '../../core/utils/recurrence';

@Component({
  selector: 'app-recurring-panel',
  standalone: true,
  imports: [CurrencyPipe, DatePipe],
  template: `
  <section class="card space-y-3">
    <div>
      <h2 class="font-semibold">Recurring transactions</h2>
      <p class="text-sm text-slate-500">
        Rent, subscriptions and salary that add themselves. Entries are created when you open the app.
      </p>
    </div>

    @for (row of rows(); track row.rule.id) {
      <div class="flex flex-wrap items-center justify-between gap-3 py-3 border-t border-slate-200 dark:border-slate-700">
        <div class="min-w-0">
          <p class="font-medium truncate">
            {{ row.rule.title }}
            @if (row.status === 'paused') {
              <span class="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">Paused</span>
            }
            @if (row.status === 'ended') {
              <span class="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300">Ended</span>
            }
          </p>
          <p class="text-xs text-slate-500">
            {{ row.schedule }}
            @if (row.status === 'active' && row.next) { · Next {{ row.next | date:'d MMM yyyy' }} }
            @if (row.rule.endDate) { · Ends {{ row.rule.endDate | date:'d MMM yyyy' }} }
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-4 shrink-0">
          <span class="font-semibold" [class]="row.rule.kind === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''">
            {{ row.rule.kind === 'income' ? '+' : '' }}{{ row.rule.amount | currency:'INR':'symbol':'1.0-2' }}
          </span>

          @if (confirmId() === row.rule.id) {
            <span class="text-xs text-slate-500">Entries already created are kept.</span>
            <button type="button" class="text-red-500 text-sm" (click)="remove(row.rule.id)">Confirm delete</button>
            <button type="button" class="text-slate-500 text-sm" (click)="confirmId.set(null)">Cancel</button>
          } @else {
            <button type="button" class="text-indigo-600 text-sm" (click)="toggle(row.rule)">
              {{ row.rule.paused ? 'Resume' : 'Pause' }}
            </button>
            <button type="button" class="text-red-500 text-sm" (click)="confirmId.set(row.rule.id)">Delete</button>
          }
        </div>
      </div>
    } @empty {
      <div class="py-6 text-center text-sm text-slate-400 border-t border-slate-200 dark:border-slate-700">
        No recurring transactions yet.
        <button type="button" class="text-indigo-600 underline" (click)="addExamples()">Add example rules</button>
      </div>
    }
  </section>`,
})
export class RecurringPanelComponent {
  store = inject(ExpenseStore);

  applied = output<number>();

  private today = toDateStr(new Date());
  confirmId = signal<string | null>(null);

  rows = computed(() =>
    sortRules(this.store.recurringRules(), this.today).map(rule => ({
      rule,
      schedule: describeSchedule(rule.startDate, rule.frequency),
      next: nextOccurrence(rule, this.today),
      status: ruleStatus(rule, this.today),
    })));

  toggle(rule: RecurringRule) {
    this.store.setPaused(rule.id, !rule.paused);
  }

  remove(id: string) {
    this.store.removeRule(id);
    this.confirmId.set(null);
  }

  addExamples() {
    const now = new Date();
    const day = (monthsAgo: number, d: number) => toDateStr(new Date(now.getFullYear(), now.getMonth() - monthsAgo, d));
    const examples: NewRecurringRule[] = [
      { kind: 'income', title: 'Salary', amount: 40000, category: 'Other', frequency: 'monthly', startDate: day(2, 1) },
      { kind: 'expense', title: 'Monthly rent', amount: 12000, category: 'Rent', frequency: 'monthly', startDate: day(2, 5) },
      { kind: 'expense', title: 'Netflix', amount: 649, category: 'Bills', frequency: 'monthly', startDate: day(1, 18) },
    ];
    examples.forEach(e => this.store.addRule(e, 'backfill'));
    this.applied.emit(this.store.applyDueRecurring());
  }
}