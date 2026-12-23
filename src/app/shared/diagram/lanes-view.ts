import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanesDiagram } from '../../core/models/diagram.models';
import { LocaleService } from '../../core/services/locale.service';
import { DIAGRAM_STYLES } from './diagram-styles';
import { DiagramState } from './diagram-state';

/** Actors in columns, with time running down: messages between them and events at one of them. */
@Component({
  selector: 'app-lanes-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="lanes" [style.grid-template-columns]="'repeat(' + d().actors.length + ', minmax(0, 1fr))'">
      @for (a of d().actors; track a.id; let i = $index) {
        <div class="life" [style.grid-column]="i + 1" [style.grid-row]="'1 / span ' + (rows().length + 1)"></div>
        <div class="box actor" [class]="'tone-' + (a.tone ?? 'primary')" [style.grid-column]="i + 1" style="grid-row: 1">
          <span class="label">{{ locale.lt(a.label) }}</span>
        </div>
      }
      @for (r of rows(); track r.e.id; let k = $index) {
        <div
          class="event"
          [class]="state.classes(r.e.tone, r.e.id)"
          [style.grid-row]="k + 2"
          [style.grid-column]="r.first + 1 + ' / span ' + r.span"
        >
          @if (r.span === 1) {
            <div class="box at" [class]="state.classes(r.e.tone, r.e.id)">{{ locale.lt(r.e.label) }}</div>
          } @else {
            <span class="text">{{ locale.lt(r.e.label) }}</span>
            <span class="line" [class.left]="r.left" [class.reply]="r.e.reply" [style.margin-inline.%]="50 / r.span">
              <span class="packet"></span>
            </span>
          }
        </div>
      }
    </div>
  `,
  styles: [
    DIAGRAM_STYLES,
    `
      :host { container-type: inline-size; }
      .lanes { display: grid; row-gap: 10px; column-gap: 0; max-width: 680px; margin: 0 auto; font-size: 0.8rem; }
      .life { justify-self: center; width: 0; border-left: 2px dashed var(--border); }
      .actor { margin: 0 4px; padding: 6px 4px; text-align: center; z-index: 1; display: flex; align-items: center; justify-content: center; }
      .event { z-index: 1; transition: opacity 0.35s; min-width: 0; }
      .event .box { opacity: 1; transform: none; }
      .at { margin: 0 4px; padding: 5px 6px; text-align: center; font-size: 0.95em; }
      .text {
        display: block; width: fit-content; max-width: 100%; margin: 0 auto 3px; padding: 0 5px; text-align: center;
        line-height: 1.25; background: var(--bg-elev); border-radius: 4px; overflow-wrap: anywhere; white-space: pre-line;
      }
      .lit .text { font-weight: 600; }
      .line { position: relative; display: block; border-top: 2px solid var(--tone); margin-bottom: 5px; }
      .line.reply { border-top-style: dashed; }
      .line::after {
        content: ''; position: absolute; top: -6px; right: 0;
        border: 5px solid transparent; border-left: 8px solid var(--tone); border-right: 0;
      }
      .line.left::after { right: auto; left: 0; border: 5px solid transparent; border-right: 8px solid var(--tone); border-left: 0; }
      @container (max-width: 290px) {
        .lanes { font-size: 0.74rem; }
        .actor { margin: 0 2px; padding: 6px 2px; }
      }
      .packet { display: none; position: absolute; top: -6px; width: 10px; height: 10px; border-radius: 50%; background: var(--tone); }
      .lit .packet { display: block; animation: along 1.1s ease-in-out infinite; }
      .lit .left .packet { animation-direction: reverse; }
      @keyframes along { from { left: 0; } to { left: calc(100% - 10px); } }
    `,
  ],
})
export class LanesView {
  protected readonly state = inject(DiagramState);
  protected readonly locale = inject(LocaleService);
  readonly d = input.required<LanesDiagram>();

  /** Events with the columns they cover. */
  protected readonly rows = computed(() => {
    const at = new Map(this.d().actors.map((a, i) => [a.id, i]));
    return this.d().events.map((e) => {
      const from = at.get(e.at ?? e.from ?? '') ?? 0;
      const to = at.get(e.at ?? e.to ?? '') ?? from;
      return { e, first: Math.min(from, to), span: Math.abs(to - from) + 1, left: to < from };
    });
  });
}
