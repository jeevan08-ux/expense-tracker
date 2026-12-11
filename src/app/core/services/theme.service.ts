import { Injectable, effect, inject, signal } from '@angular/core';
import { StorageService } from './storage.service';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private storage = inject(StorageService);

  private getSystemTheme(): boolean {
    return typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
        : false;
  }

  readonly dark = signal<boolean>(
    this.storage.get<boolean | null>('dark', null) ?? this.getSystemTheme()
  );

  constructor() {
    effect(() => {
      document.documentElement.classList.toggle('dark', this.dark());
      this.storage.set('dark', this.dark());
    });
  }

  toggle() { this.dark.update(d => !d); }
}