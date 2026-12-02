import { Injectable, signal } from '@angular/core';

/** Open/close state of the app-wide keyboard shortcuts popup. */
@Injectable({ providedIn: 'root' })
export class ShortcutsService {
  readonly isOpen = signal(false);

  open(): void {
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }
}
