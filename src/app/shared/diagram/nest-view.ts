import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { NestBox, NestDiagram } from '../../core/models/diagram.models';
import { LocaleService } from '../../core/services/locale.service';
import { DIAGRAM_STYLES } from './diagram-styles';
import { DiagramState } from './diagram-state';

/** Boxes inside boxes: what contains, owns or protects what. */
@Component({
  selector: 'app-nest-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  template: `
    <div class="kids" [class.col]="d().dir === 'col'">
      @for (b of d().boxes; track b.id) {
        <ng-container [ngTemplateOutlet]="boxTpl" [ngTemplateOutletContext]="{ $implicit: b, above: [] }" />
      }
    </div>

    <ng-template #boxTpl let-b let-above="above">
      <div class="nest" [class]="classes(b, above)">
        <div class="head">
          <span class="label">{{ locale.lt(b.label) }}</span>
          @if (b.note) {
            <span class="note">{{ locale.lt(b.note) }}</span>
          }
        </div>
        @if (b.children) {
          <div class="kids" [class.col]="b.dir === 'col'">
            @for (c of b.children; track c.id) {
              <ng-container [ngTemplateOutlet]="boxTpl" [ngTemplateOutletContext]="{ $implicit: c, above: path(b, above) }" />
            }
          </div>
        }
      </div>
    </ng-template>
  `,
  styles: [
    DIAGRAM_STYLES,
    `
      .kids { display: flex; flex-wrap: wrap; gap: 8px; align-items: stretch; }
      .kids.col { flex-direction: column; flex-wrap: nowrap; }
      .kids.col > .nest { flex: none; }
      .nest {
        flex: 1 1 88px; min-width: 0; padding: 7px 8px; border-radius: 9px; font-size: 0.82rem; line-height: 1.25;
        border: 1.5px solid color-mix(in srgb, var(--tone) 50%, var(--bg-elev));
        background: color-mix(in srgb, var(--tone) 8%, var(--bg-elev));
        overflow-wrap: anywhere; transition: box-shadow 0.35s, border-color 0.35s, background-color 0.35s, opacity 0.35s;
      }
      .head { text-align: center; white-space: pre-line; transition: opacity 0.35s; }
      .kids { margin-top: 0; }
      .head + .kids { margin-top: 7px; }
      .nest.lit {
        border-color: var(--tone); background: color-mix(in srgb, var(--tone) 17%, var(--bg-elev));
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--tone) 28%, transparent);
      }
      /* Only the box's own label fades: its children have a state of their own. */
      .nest.dim, .nest.past { opacity: 1; }
      .nest.dim { border-color: var(--border); background: transparent; }
      .nest.dim > .head { opacity: 0.4; }
      .nest.past > .head { opacity: 0.75; }
      .nest.later { opacity: 0; }
    `,
  ],
})
export class NestView {
  protected readonly state = inject(DiagramState);
  protected readonly locale = inject(LocaleService);
  readonly d = input.required<NestDiagram>();

  /** Everything inside a lit box keeps its normal look. */
  protected classes(b: NestBox, above: readonly string[]): string {
    const own = this.state.classes(b.tone, b.id);
    const inLit = own.endsWith(' dim') && above.some((id) => this.state.isLit(id));
    return inLit ? `tone-${b.tone ?? 'plain'}` : own;
  }

  protected path(b: NestBox, above: readonly string[]): string[] {
    return [...above, b.id];
  }
}
