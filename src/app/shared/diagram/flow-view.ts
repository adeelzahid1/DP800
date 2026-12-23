import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FlowDiagram } from '../../core/models/diagram.models';
import { LocaleService } from '../../core/services/locale.service';
import { DIAGRAM_STYLES } from './diagram-styles';
import { DiagramState } from './diagram-state';

/** A chain of steps: side by side when there is room, otherwise from top to bottom. */
@Component({
  selector: 'app-flow-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flow" [class.long]="long()">
      @for (n of d().nodes; track n.id; let first = $first) {
        @if (!first) {
          <div class="arrow" [class]="state.classes(n.tone, n.id)">
            @if (n.via) {
              <span class="via">{{ locale.lt(n.via) }}</span>
            }
            <span class="line"><span class="packet"></span></span>
          </div>
        }
        <div class="box node" [class]="state.classes(n.tone, n.id)">
          <span class="label">{{ locale.lt(n.label) }}</span>
          @if (n.note) {
            <span class="note">{{ locale.lt(n.note) }}</span>
          }
        </div>
      }
    </div>
    @if (d().loop; as loop) {
      <div class="box loop" [class]="state.classes('accent', 'loop')">
        <span class="turn">↺</span> {{ locale.lt(loop) }}
      </div>
    }
  `,
  styles: [
    DIAGRAM_STYLES,
    `
      :host { container-type: inline-size; }
      .flow { display: flex; flex-direction: column; align-items: stretch; max-width: 460px; margin: 0 auto; }
      .node { padding: 8px 10px; text-align: center; font-size: 0.86rem; }
      .arrow { display: flex; align-items: center; justify-content: center; position: relative; min-height: 28px; font-size: 0.76rem; }
      .line { position: relative; width: 2px; align-self: stretch; background: var(--tone); margin-bottom: 6px; }
      .line::after {
        content: ''; position: absolute; left: 50%; bottom: -6px; transform: translateX(-50%);
        border: 5px solid transparent; border-top: 7px solid var(--tone); border-bottom: 0;
      }
      .via { position: absolute; left: calc(50% + 12px); right: 0; color: var(--text-dim); line-height: 1.2; }
      .packet { display: none; position: absolute; width: 8px; height: 8px; border-radius: 50%; background: var(--tone); left: -3px; top: 0; }
      .lit .packet { display: block; animation: down 0.9s ease-in-out infinite; }
      .loop { max-width: 460px; margin: 10px auto 0; padding: 6px 10px; text-align: center; font-size: 0.82rem; border-style: dashed; }
      .turn { display: inline-block; font-weight: 700; color: var(--tone); }
      .loop.lit .turn { animation: turn 1.6s linear infinite; }
      @keyframes down { from { top: -2px; } to { top: calc(100% - 2px); } }
      @keyframes along { from { left: -2px; } to { left: calc(100% - 2px); } }
      @keyframes turn { to { transform: rotate(-360deg); } }

      @container (min-width: 600px) {
        .flow:not(.long) { flex-direction: row; max-width: none; }
        .flow:not(.long) .node { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
        .flow:not(.long) .arrow { flex: 0 0 auto; flex-direction: column; min-width: 34px; max-width: 92px; padding: 0 2px; }
        .flow:not(.long) .via { position: static; text-align: center; margin-bottom: 3px; }
        .flow:not(.long) .line { width: auto; min-width: 26px; height: 2px; margin: 0 6px 0 0; }
        .flow:not(.long) .line::after {
          left: auto; right: -6px; bottom: auto; top: 50%; transform: translateY(-50%);
          border: 5px solid transparent; border-left: 7px solid var(--tone); border-right: 0;
        }
        .flow:not(.long) .packet { top: -3px; left: 0; }
        .flow:not(.long) .lit .packet { animation-name: along; }
        .flow:not(.long) + .loop { max-width: none; }
      }
    `,
  ],
})
export class FlowView {
  protected readonly state = inject(DiagramState);
  protected readonly locale = inject(LocaleService);
  readonly d = input.required<FlowDiagram>();

  /** Too many steps for one row, even on a wide screen. */
  protected readonly long = computed(() => this.d().nodes.length > 5);
}
