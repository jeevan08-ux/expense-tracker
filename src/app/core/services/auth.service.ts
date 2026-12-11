import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { delay } from 'rxjs/operators';
import { StorageService } from './storage.service';

export interface Session { email: string; token: string; expiresAt: number; }

const SESSION_MS = 30 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private storage = inject(StorageService);
  private session = signal<Session | null>(this.restore());

  readonly user = computed(() => this.session()?.email ?? null);
  readonly token = computed(() => this.session()?.token ?? null);

  isLoggedIn(): boolean {
    const s = this.session();
    if (!s) return false;
    if (Date.now() > s.expiresAt) { this.logout(); return false; }
    return true;
  }

  login(email: string, password: string): Observable<Session> {
    return defer(() => {
      if (password.length < 6) return throwError(() => new Error('Invalid email or password'));
      const s: Session = {
        email,
        token: 'fake-jwt-' + crypto.randomUUID(),
        expiresAt: Date.now() + SESSION_MS,
      };
      this.session.set(s);
      this.storage.set('session', s);
      return of(s);
    }).pipe(delay(700));
  }

  logout(): void {
    this.session.set(null);
    this.storage.remove('session');
  }

  private restore(): Session | null {
    const s = this.storage.get<Session | null>('session', null);
    return s && Date.now() < s.expiresAt ? s : null;
  }
}