import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { DecideDiagram } from '../../core/models/diagram.models';
import { LocaleService } from '../../core/services/locale.service';
import { DIAGRAM_STYLES } from './diagram-styles';
import { DiagramState } from './diagram-state';

/** Questions from top to bottom: "yes" goes right to the answer, "no" goes down. */
@Component({
  selector: 'app-decide-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ladder">
      @for (r of d().rows; track r.id) {
        <div class="box ask" [class]="state.classes('plain', r.id)">{{ locale.lt(r.ask) }}</div>
        <div class="yes" [class]="state.classes(r.tone ?? 'ok', r.id)">
          <span>{{ locale.t('diagram.yes') }}</span>
          <span class="right"></span>
        </div>
        <div class="box pick" [class]="state.classes(r.tone ?? 'ok', r.id)">{{ locale.lt(r.yes) }}</div>
        <div class="no"><span class="down"></span>{{ locale.t('diagram.no') }}</div>
      }
      <div class="box pick last" [class]="state.classes('primary', 'else')">{{ locale.lt(d().otherwise) }}</div>
    </div>
  `,
  styles: [
    DIAGRAM_STYLES,
    `
      :host { container-type: inline-size; }
      .ladder {
        display: grid; grid-template-columns: minmax(0, 1.15fr) 40px minmax(0, 1fr); align-items: center;
        max-width: 640px; margin: 0 auto; font-size: 0.84rem;
      }
      .ask, .pick { padding: 7px 9px; }
      .ask { grid-column: 1; }
      .pick { font-weight: 600; text-align: center; }
      .yes { text-align: center; font-size: 0.74rem; font-weight: 700; color: var(--tone); line-height: 1.1; transition: opacity 0.35s; }
      .right { display: block; position: relative; height: 2px; margin: 3px 9px 0 3px; background: var(--tone); }
      .right::after {
        content: ''; position: absolute; right: -6px; top: -4px;
        border: 5px solid transparent; border-left: 7px solid var(--tone); border-right: 0;
      }
      .lit .right::after { animation: nudge 0.8s ease-in-out infinite alternate; }
      .no { grid-column: 1; display: flex; align-items: center; justify-content: center; gap: 8px; height: 26px; font-size: 0.74rem; font-weight: 700; color: var(--text-dim); }
      .down { position: relative; width: 2px; height: 16px; background: var(--text-dim); }
      .down::after {
        content: ''; position: absolute; left: -4px; bottom: -4px;
        border: 5px solid transparent; border-top: 7px solid var(--text-dim); border-bottom: 0;
      }
      .last { grid-column: 1; }
      @container (max-width: 290px) {
        .ladder { grid-template-columns: minmax(0, 1.1fr) 34px minmax(0, 1fr); font-size: 0.78rem; }
        .ask, .pick { padding: 6px; }
      }
      @keyframes nudge { to { transform: translateX(4px); } }
    `,
  ],
})
export class DecideView {
  protected readonly state = inject(DiagramState);
  protected readonly locale = inject(LocaleService);
  readonly d = input.required<DecideDiagram>();
}
