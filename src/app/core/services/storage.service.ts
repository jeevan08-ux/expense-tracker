import { Injectable } from '@angular/core';

interface Envelope<T> { v: number; data: T; }

@Injectable({ providedIn: 'root' })
export class StorageService {
  private readonly prefix = 'et:';

  get<T>(key: string, fallback: T, version = 1): T {
    try {
      const raw = localStorage.getItem(this.prefix + key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Envelope<T>;
      return parsed.v === version ? parsed.data : fallback; 
    } catch {
      return fallback;
    }
  }

  set<T>(key: string, data: T, version = 1): void {
    try {
      localStorage.setItem(this.prefix + key, JSON.stringify({ v: version, data } as Envelope<T>));
    } catch {
      console.warn('Storage write failed (quota or private mode)');
    }
  }

  remove(key: string): void {
    localStorage.removeItem(this.prefix + key);
  }
}