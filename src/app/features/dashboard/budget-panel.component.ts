import { Component, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { CATEGORIES, Category } from '../../core/models/expense.model';
import { ExpenseStore } from '../../core/services/expense.store';

@Component({
  selector: 'app-budget-panel',
  standalone: true,
  imports: [CurrencyPipe],
  template: `
  <section class="card space-y-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="font-semibold">Monthly budgets</h2>
        <p class="text-xs text-slate-500">Tracks the selected month, or the current month</p>
      </div>
      <div class="flex gap-2">
        <select class="field w-auto" (change)="category.set($any($event.target).value)">
          @for (c of categories; track c) { <option [value]="c">{{ c }}</option> }
        </select>
        <input class="field w-32" type="number" min="0" placeholder="Limit"
               [value]="amount() ?? ''" (input)="amount.set($any($event.target).valueAsNumber || null)" />
        <button class="btn-primary" (click)="save()">Set</button>
      </div>
    </div>

    @for (b of store.budgetStatus(); track b.category) {
      <div>
        <div class="flex justify-between text-sm mb-1">
          <span>{{ b.category }}</span>
          <span>
            {{ b.spent | currency:'INR':'symbol':'1.0-0' }} / {{ b.limit | currency:'INR':'symbol':'1.0-0' }}
            <button (click)="store.setBudget(b.category, null)" aria-label="Remove budget"
                    class="ml-2 text-slate-400 hover:text-red-500">✕</button>
          </span>
        </div>
        <div class="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div class="h-full rounded-full transition-all" [class]="barColor(b.pct)"
               [style.width.%]="b.pct > 100 ? 100 : b.pct"></div>
        </div>
        @if (b.pct >= 100) {
          <p class="text-xs text-red-500 mt-1">Over budget by {{ (b.spent - b.limit) | currency:'INR':'symbol':'1.0-0' }}</p>
        } @else if (b.pct >= 80) {
          <p class="text-xs text-amber-500 mt-1">{{ b.pct }}% used</p>
        }
      </div>
    } @empty {
      <p class="text-sm text-slate-400">No budgets set. Pick a category and a limit above.</p>
    }
  </section>`,
})
export class BudgetPanelComponent {
  store = inject(ExpenseStore);
  categories = CATEGORIES;
  category = signal<Category>('Food');
  amount = signal<number | null>(null);

  save() {
    this.store.setBudget(this.category(), this.amount());
    this.amount.set(null);
  }

  barColor(pct: number) {
    return pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500';
  }
}