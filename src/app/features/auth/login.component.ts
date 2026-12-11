import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
  <div class="min-h-screen grid lg:grid-cols-2 app-bg text-slate-800 dark:text-slate-100">
  <div class="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white">
    <div class="flex items-center gap-2 text-lg font-semibold">
      <div class="w-9 h-9 rounded-xl bg-white/20 grid place-items-center font-bold">E</div> Expense IQ
    </div>
    <div>
      <h2 class="text-4xl font-semibold leading-tight">Know where every rupee goes.</h2>
      <p class="mt-4 text-indigo-100 max-w-md">Track expenses, set monthly budgets and spot spending trends with live charts.</p>
    </div>
    <p class="text-sm text-indigo-200">Built with Angular, RxJS and Tailwind CSS</p>
  </div>

  <div class="flex items-center justify-center p-6">
    <form [formGroup]="form" (ngSubmit)="submit()" class="card w-full max-w-sm space-y-4 animate-fade-up">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Welcome back</h1>
        <p class="text-sm text-slate-500">Sign in to continue</p>
      </div>

      <div>
        <input formControlName="email" type="email" placeholder="Email" autocomplete="email" class="field" />
        @if (email.touched && email.invalid) {
          <p class="text-red-500 text-xs mt-1">{{ email.hasError('required') ? 'Email is required' : 'Enter a valid email' }}</p>
        }
      </div>

      <div>
        <div class="relative">
          <input formControlName="password" [type]="showPass() ? 'text' : 'password'"
                 placeholder="Password (min 6)" autocomplete="current-password" class="field pr-14" />
          <button type="button" (click)="showPass.set(!showPass())" class="absolute right-3 top-3 text-xs text-indigo-600">
            {{ showPass() ? 'Hide' : 'Show' }}
          </button>
        </div>
        @if (password.touched && password.invalid) {
          <p class="text-red-500 text-xs mt-1">Password must be at least 6 characters</p>
        }
      </div>

      @if (error()) { <p class="text-red-500 text-sm text-center">{{ error() }}</p> }

      <button class="btn-primary w-full" [disabled]="form.invalid || loading()">
        {{ loading() ? 'Signing in...' : 'Login' }}
      </button>
      <p class="text-xs text-center text-slate-400">Demo: any valid email and a 6+ character password</p>
    </form>
  </div>
</div>`,
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);

//   returnUrl = input<string>('/dashboard');
  returnUrl = input<string | undefined>('/dashboard');

  loading = signal(false);
  error = signal('');
  showPass = signal(false);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  get email() { return this.form.controls.email; }
  get password() { return this.form.controls.password; }

  submit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.loading.set(true);
    this.error.set('');
    const { email, password } = this.form.getRawValue();

    this.auth.login(email, password).subscribe({
      next: () => this.router.navigateByUrl(this.safeUrl(this.returnUrl())),
      error: (e: Error) => { this.error.set(e.message); this.loading.set(false); },
    });
  }

  private safeUrl(url?: string): string {
    return url && url.startsWith('/') && !url.startsWith('//') ? url : '/dashboard';
    }
}