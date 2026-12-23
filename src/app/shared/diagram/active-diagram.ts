import { Injectable, signal } from '@angular/core';

/** Which diagram is playing: at most one at a time, however many are on the page. */
@Injectable({ providedIn: 'root' })
export class ActiveDiagram {
  private readonly token = signal<object | null>(null);
  readonly current = this.token.asReadonly();

  claim(token: object): void {
    this.token.set(token);
  }

  release(token: object): void {
    if (this.token() === token) this.token.set(null);
  }
}
