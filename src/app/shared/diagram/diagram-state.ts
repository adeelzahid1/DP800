import { Injectable, computed, signal } from '@angular/core';
import { DiagramStep, DiagramTone } from '../../core/models/diagram.models';
import { laterIds, litIds, pastIds } from '../../core/utils/diagram';

/** The active step of one diagram, and what it means for each part. Provided by app-diagram. */
@Injectable()
export class DiagramState {
  readonly steps = signal<readonly DiagramStep[]>([]);
  /** -1: no step is active and the whole diagram is shown. */
  readonly step = signal(-1);

  private readonly lit = computed(() => litIds(this.steps(), this.step()));
  private readonly past = computed(() => pastIds(this.steps(), this.step()));
  private readonly later = computed(() => laterIds(this.steps(), this.step()));

  isLit(id: string): boolean {
    return this.lit().has(id);
  }

  isLater(id: string): boolean {
    return this.later().has(id);
  }

  /** CSS classes for a part known by any of these ids (most specific first). */
  classes(tone: DiagramTone | undefined, ...ids: string[]): string {
    if (this.step() < 0) return `tone-${tone ?? 'plain'}`;
    const lit = this.lit();
    const hit = ids.find((id) => lit.has(id));
    if (ids.some((id) => this.later().has(id))) return `tone-${tone ?? 'plain'} later`;
    if (hit !== undefined) {
      const now = lit.get(hit) ?? tone ?? 'plain';
      return `tone-${now === 'plain' ? 'primary' : now} lit`;
    }
    const past = this.past();
    return `tone-${tone ?? 'plain'} ${ids.some((id) => past.has(id)) ? 'past' : 'dim'}`;
  }
}
