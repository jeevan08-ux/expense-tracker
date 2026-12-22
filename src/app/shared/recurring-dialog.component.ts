import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { map } from 'rxjs';
import { CATEGORIES, Category } from '../core/models/expense.model';
import { Frequency, NewRecurringRule, RecurringKind, RecurringRule } from '../core/models/recurring.model';
import { toDateStr } from '../core/services/expense.store';
import {
  describeSchedule, dueDates, isValidDate, lastOccurrenceOnOrBefore, upcomingDates, validateRule,
} from '../core/utils/recurrence';

export type RuleMode = 'backfill' | 'fromNext';
export interface RuleSubmit { value: NewRecurringRule; mode: RuleMode; }

const dayText = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

@Component({
  selector: 'app-recurring-dialog',
  standalone: true,
  imports: [ReactiveFormsModule],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" (click)="closed.emit()">
    <form [formGroup]="form" (ngSubmit)="submit()" (click)="$event.stopPropagation()"
          class="card w-full max-w-lg space-y-4 text-slate-800 dark:text-slate-100 max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900"
          role="dialog" aria-modal="true" aria-labelledby="rule-title">

      <h2 id="rule-title" class="text-lg font-semibold">
        {{ editing() ? 'Edit recurring transaction' : 'Add recurring transaction' }}
      </h2>

      <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type">
        @for (k of kinds; track k.value) {
          <label class="flex items-center justify-center p-2.5 rounded-xl border text-sm font-medium transition cursor-pointer"
                 [class]="kindClass(k.value)">
            <input type="radio" class="sr-only" formControlName="kind" [value]="k.value" />
            {{ k.label }}
          </label>
        }
      </div>

      <input formControlName="title" placeholder="Title (for example Rent, Netflix, Salary)" class="field" aria-label="Title" />

      <div class="grid gap-3 sm:grid-cols-2">
        <input formControlName="amount" type="number" min="1" placeholder="Amount" class="field" aria-label="Amount" />
        @if (values().kind === 'expense') {
          <select formControlName="category" class="field" aria-label="Category">
            @for (c of categories; track c) { <option [value]="c">{{ c }}</option> }
          </select>
        }
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <label class="text-sm space-y-1 block">
          <span class="text-slate-500">Repeats</span>
          <select formControlName="frequency" class="field">
            @for (f of frequencies; track f.value) { <option [value]="f.value">{{ f.label }}</option> }
          </select>
        </label>
        <label class="text-sm space-y-1 block">
          <span class="text-slate-500">Start date</span>
          <input type="date" formControlName="startDate" class="field dark:[color-scheme:dark]" />
        </label>
      </div>

      <label class="text-sm space-y-1 block">
        <span class="text-slate-500">End date (optional)</span>
        <input type="date" formControlName="endDate" [min]="values().startDate" class="field dark:[color-scheme:dark]" />
      </label>

      @if (showModeChoice()) {
        <fieldset class="space-y-2 rounded-lg border border-slate-200 dark:border-slate-700 p-3 text-sm">
          <legend class="px-1 text-slate-500">The start date is in the past</legend>
          <label class="flex items-center gap-2">
            <input type="radio" formControlName="mode" value="backfill" /> Add the past entries now
          </label>
          <label class="flex items-center gap-2">
            <input type="radio" formControlName="mode" value="fromNext" /> Start from the next occurrence
          </label>
        </fieldset>
      }

      @if (scheduleValid()) {
        <div class="rounded-lg bg-slate-100 dark:bg-slate-800 p-3 text-sm space-y-1">
          <p class="font-medium">{{ schedule() }}</p>
          @if (pastDates().length) {
            <p class="text-slate-500">
              Adds {{ pastDates().length }} past {{ pastDates().length === 1 ? 'entry' : 'entries' }} now: {{ pastText() }}
            </p>
          }
          <p class="text-slate-500">
            @if (upcoming().length) { Next: {{ upcomingText() }} } @else { No upcoming entries. The end date has passed. }
          </p>
        </div>
      }

      @if (editing()) {
        <p class="text-xs text-slate-500">
          Changes to the amount, title or category apply to future entries only. Changing the schedule never creates past entries.
        </p>
      }

      @if (submitted() && errors().length) {
        <ul class="list-disc pl-5 text-sm text-red-500 space-y-1" role="alert">
          @for (e of errors(); track e) { <li>{{ e }}</li> }
        </ul>
      }

      <div class="flex justify-end gap-3 pt-1">
        <button type="button" class="px-4 py-2 text-slate-500" (click)="closed.emit()">Cancel</button>
        <button class="btn-primary">{{ editing() ? 'Save changes' : 'Add rule' }}</button>
      </div>
    </form>
  </div>`,
})
export class RecurringDialogComponent implements OnInit {
  private fb = inject(FormBuilder);

  rule = input<RecurringRule | null>(null);
  saved = output<RuleSubmit>();
  closed = output<void>();

  private today = toDateStr(new Date());
  submitted = signal(false);

  categories = CATEGORIES;
  kinds: { value: RecurringKind; label: string }[] = [
    { value: 'expense', label: 'Expense' },
    { value: 'income', label: 'Income' },
  ];
  frequencies: { value: Frequency; label: string }[] = [
    { value: 'weekly', label: 'Every week' },
    { value: 'monthly', label: 'Every month' },
    { value: 'yearly', label: 'Every year' },
  ];

  form = this.fb.nonNullable.group({
    kind: ['expense' as RecurringKind],
    title: [''],
    amount: [null as number | null],
    category: ['Food' as Category],
    frequency: ['monthly' as Frequency],
    startDate: [toDateStr(new Date())],
    endDate: [''],
    mode: ['backfill' as RuleMode],
  });

  values = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  editing = computed(() => this.rule() !== null);

  candidate = computed<NewRecurringRule>(() => {
    const v = this.values();
    return {
      kind: v.kind,
      title: v.title,
      amount: Number(v.amount),
      category: v.kind === 'income' ? 'Other' : v.category,
      frequency: v.frequency,
      startDate: v.startDate,
      endDate: v.endDate || undefined,
    };
  });

  errors = computed(() =>
    validateRule(this.candidate(), this.today, !this.editing() && this.values().mode === 'backfill'));

  scheduleValid = computed(() => {
    const c = this.candidate();
    return isValidDate(c.startDate)
      && (c.endDate === undefined || (isValidDate(c.endDate) && c.endDate >= c.startDate));
  });

  schedule = computed(() => describeSchedule(this.candidate().startDate, this.candidate().frequency));

  showModeChoice = computed(() =>
    !this.editing() && this.scheduleValid() && lastOccurrenceOnOrBefore(this.candidate(), this.today) !== null);

  pastDates = computed(() =>
    this.scheduleValid() && !this.editing() && this.values().mode === 'backfill'
      ? dueDates({ ...this.candidate(), lastGenerated: undefined }, this.today)
      : []);

  upcoming = computed(() => (this.scheduleValid() ? upcomingDates(this.candidate(), this.today, 3) : []));

  pastText = computed(() => {
    const dates = this.pastDates();
    const shown = dates.slice(0, 3).map(dayText).join(', ');
    return dates.length > 3 ? `${shown} and ${dates.length - 3} more` : shown;
  });

  upcomingText = computed(() => this.upcoming().map(dayText).join(', '));

  ngOnInit() {
    const r = this.rule();
    if (!r) return;
    this.form.patchValue({
      kind: r.kind,
      title: r.title,
      amount: r.amount,
      category: r.category,
      frequency: r.frequency,
      startDate: r.startDate,
      endDate: r.endDate ?? '',
      mode: 'fromNext',
    });
    this.form.controls.kind.disable(); 
  }

  kindClass(kind: RecurringKind): string {
    const selected = this.values().kind === kind;
    if (selected) return 'border-indigo-600 bg-indigo-600 text-white';
    return this.editing()
      ? 'border-slate-200 dark:border-slate-700 text-slate-400 opacity-50'
      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800';
  }

  submit() {
    this.submitted.set(true);
    if (this.errors().length) return;
    this.saved.emit({ value: this.candidate(), mode: this.values().mode });
  }
}