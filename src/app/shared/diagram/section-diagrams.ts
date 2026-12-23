import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Diagram as DiagramData } from '../../core/models/diagram.models';
import { ContentService } from '../../core/services/content.service';
import { Diagram } from './diagram';

/** The diagrams of one lesson section, for pages that show a section outside its lesson. */
@Component({
  selector: 'app-section-diagrams',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Diagram],
  template: `
    @for (d of shown(); track d.id) {
      <app-diagram [diagram]="d" />
    }
  `,
})
export class SectionDiagrams {
  private readonly content = inject(ContentService);
  readonly subtopic = input.required<string>();
  readonly section = input.required<number>();

  private readonly all = signal<readonly DiagramData[]>([]);
  protected readonly shown = computed(() => this.all().filter((d) => d.section === this.section()));

  constructor() {
    effect((onCleanup) => {
      const sub = this.content.refById().get(this.subtopic())?.subtopic;
      let current = true;
      onCleanup(() => (current = false));
      this.all.set([]);
      if (!sub) return;
      this.content
        .getDiagrams(sub)
        .catch(() => [])
        .then((list) => current && this.all.set(list));
    });
  }
}
