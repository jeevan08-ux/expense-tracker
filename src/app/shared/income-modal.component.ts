import { Component, inject, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NewIncome } from '../core/models/income.model';
import { toDateStr } from '../core/services/expense.store';

@Component({
  selector: 'app-income-modal',
  standalone: true,
  imports: [ReactiveFormsModule],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" (click)="closed.emit()">
    <form [formGroup]="form" (ngSubmit)="submit()" (click)="$event.stopPropagation()"
          class="card w-full max-w-md space-y-3 text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900" role="dialog" aria-modal="true">
      <h2 class="text-lg font-semibold">Add income</h2>

      <div>
        <input formControlName="source" placeholder="Source (e.g. Salary, Freelance)" class="field" />
        @if (c.source.touched && c.source.invalid) {
          <p class="text-red-500 text-xs mt-1">Source is required (max 60 characters)</p>
        }
      </div>

      <div>
        <input formControlName="amount" type="number" min="1" placeholder="Amount" class="field" />
        @if (c.amount.touched && c.amount.invalid) {
          <p class="text-red-500 text-xs mt-1">Enter an amount of at least 1</p>
        }
      </div>

      <input formControlName="date" type="date" class="field" />
      <textarea formControlName="note" rows="2" placeholder="Note (optional)" class="field"></textarea>

      <div class="flex justify-end gap-3 pt-2">
        <button type="button" (click)="closed.emit()" class="px-4 py-2 text-slate-500">Cancel</button>
        <button class="btn-primary" [disabled]="form.invalid">Add income</button>
      </div>
    </form>
  </div>`,
})
export class IncomeModalComponent {
  private fb = inject(FormBuilder);

  saved = output<NewIncome>();
  closed = output<void>();

  form = this.fb.nonNullable.group({
    source: ['', [Validators.required, Validators.maxLength(60), Validators.pattern(/\S/)]],
    amount: [null as number | null, [Validators.required, Validators.min(1)]],
    date: [toDateStr(new Date()), Validators.required],
    note: [''],
  });

  get c() { return this.form.controls; }

  submit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saved.emit({
      source: v.source.trim(),
      amount: Number(v.amount),
      date: v.date,
      note: v.note.trim() || undefined,
    });
  }
}