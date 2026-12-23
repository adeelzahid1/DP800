import { ChangeDetectionStrategy, Component, inject, input, linkedSignal } from '@angular/core';
import { Diagram as DiagramData } from '../../core/models/diagram.models';
import { ContentService } from '../../core/services/content.service';
import { LocaleService } from '../../core/services/locale.service';
import { Diagram } from './diagram';

/** "See the diagram" under an explanation: loads the lesson diagram on request. */
@Component({
  selector: 'app-question-diagram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Diagram],
  template: `
    @if (status() !== 'missing') {
      <button type="button" class="btn btn-sm" [attr.aria-expanded]="status() === 'open'" (click)="toggle()">
        {{ status() === 'open' ? locale.t('q.hideDiagram') : locale.t('q.showDiagram') }}
      </button>
      @if (status() === 'open' && loaded(); as d) {
        <app-diagram [diagram]="d" />
      }
    }
  `,
  styles: `:host { display: block; margin-top: 8px; }`,
})
export class QuestionDiagram {
  /** "subtopic/diagram-id" */
  readonly ref = input.required<string>();

  protected readonly locale = inject(LocaleService);
  private readonly content = inject(ContentService);

  protected readonly status = linkedSignal<string, 'closed' | 'open' | 'missing'>({
    source: this.ref,
    computation: () => 'closed',
  });
  protected readonly loaded = linkedSignal<string, DiagramData | null>({
    source: this.ref,
    computation: () => null,
  });

  protected async toggle(): Promise<void> {
    if (this.status() === 'open') return this.status.set('closed');
    const ref = this.ref();
    const diagram = this.loaded() ?? (await this.content.getDiagram(ref));
    if (ref !== this.ref()) return;
    this.loaded.set(diagram);
    this.status.set(diagram ? 'open' : 'missing');
  }
}
