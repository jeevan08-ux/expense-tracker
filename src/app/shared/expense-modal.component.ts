import { Component, OnInit, inject, input, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CATEGORIES, Category, Expense, NewExpense } from '../core/models/expense.model';
import { toDateStr } from '../core/services/expense.store';

@Component({
  selector: 'app-expense-modal',
  standalone: true,
  imports: [ReactiveFormsModule],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" (click)="closed.emit()">
    <form [formGroup]="form" (ngSubmit)="submit()" (click)="$event.stopPropagation()"
          class="card w-full max-w-md space-y-3 text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900" role="dialog" aria-modal="true">
      <h2 class="text-lg font-semibold">{{ expense() ? 'Edit expense' : 'Add expense' }}</h2>

      <div>
        <input formControlName="title" placeholder="Title" class="field" />
        @if (c.title.touched && c.title.invalid) {
          <p class="text-red-500 text-xs mt-1">Title is required (max 60 characters)</p>
        }
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <input formControlName="amount" type="number" min="1" placeholder="Amount" class="field" />
          @if (c.amount.touched && c.amount.invalid) {
            <p class="text-red-500 text-xs mt-1">Enter an amount of at least 1</p>
          }
        </div>
        <select formControlName="category" class="field">
          @for (x of categories; track x) { <option [value]="x">{{ x }}</option> }
        </select>
      </div>

      <input formControlName="date" type="date" class="field" />
      <textarea formControlName="note" rows="2" placeholder="Note (optional)" class="field"></textarea>

      <div class="flex justify-end gap-3 pt-2">
        <button type="button" (click)="closed.emit()" class="px-4 py-2 text-slate-500">Cancel</button>
        <button class="btn-primary" [disabled]="form.invalid">{{ expense() ? 'Save changes' : 'Add' }}</button>
      </div>
    </form>
  </div>`,
})
export class ExpenseModalComponent implements OnInit {
  private fb = inject(FormBuilder);

  expense = input<Expense | null>(null);
  saved = output<NewExpense>();
  closed = output<void>();

  categories = CATEGORIES;
  form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(60)]],
    amount: [null as number | null, [Validators.required, Validators.min(1)]],
    category: ['Food' as Category],
    date: [toDateStr(new Date()), Validators.required],
    note: [''],
  });

  get c() { return this.form.controls; }

  ngOnInit() {
    const e = this.expense();
    if (e) this.form.patchValue({ title: e.title, amount: e.amount, category: e.category, date: e.date, note: e.note ?? '' });
  }

  submit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saved.emit({
      title: v.title.trim(),
      amount: Number(v.amount),
      category: v.category,
      date: v.date,
      note: v.note.trim() || undefined,
    });
  }
}