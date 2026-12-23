import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { GraphDiagram, GraphNode } from '../../core/models/diagram.models';
import { LocaleService } from '../../core/services/locale.service';
import { DIAGRAM_WIDTH, edgeGeometry, nodeSize } from '../../core/utils/diagram';
import { DIAGRAM_STYLES } from './diagram-styles';
import { DiagramState } from './diagram-state';

/**
 * Nodes placed freely with lines between them. The lines are SVG; the nodes are
 * HTML on top of it, so their text wraps and stays readable on a phone.
 */
@Component({
  selector: 'app-graph-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="canvas" [style.aspect-ratio]="width + ' / ' + d().height">
      @for (n of zones(); track n.id) {
        <div class="zone" [class]="state.classes(n.tone, n.id)" [style]="place(n)">
          <span class="label">{{ locale.lt(n.label) }}</span>
        </div>
      }
      <svg [attr.viewBox]="'0 0 ' + width + ' ' + d().height" aria-hidden="true">
        @for (s of d().shapes ?? []; track s.id) {
          <path
            class="shape"
            [class]="state.classes(s.tone, s.id)"
            [class.fill]="s.fill"
            [class.dashed]="s.dashed"
            [attr.d]="s.d"
          />
        }
        @for (e of edges(); track e.edge.id) {
          <g class="edge" [class]="state.classes(e.edge.tone, e.edge.id)">
            <path [class.dashed]="e.edge.dashed" [attr.d]="e.geo.path" />
            @for (h of e.geo.heads; track $index) {
              <polygon [attr.points]="h" />
            }
            @if (animate() && state.isLit(e.edge.id)) {
              <circle r="3.6">
                <animateMotion [attr.path]="e.geo.path" dur="1.2s" repeatCount="indefinite" />
              </circle>
            }
          </g>
        }
      </svg>
      @for (e of edges(); track e.edge.id) {
        @if (e.edge.label) {
          <span
            class="edge-label"
            [class]="state.classes(e.edge.tone, e.edge.id)"
            [style.left.%]="(e.geo.label.x / width) * 100"
            [style.top.%]="(e.geo.label.y / d().height) * 100"
          >{{ locale.lt(e.edge.label) }}</span>
        }
      }
      @for (n of nodes(); track n.id) {
        <div
          class="node"
          [class]="'as-' + (n.shape ?? 'box') + ' ' + state.classes(n.tone, n.id)"
          [class.box]="n.shape !== 'dot' && n.shape !== 'text'"
          [style]="place(n)"
        >
          @if (n.shape === 'dot') {
            <span class="beside" [class]="'side-' + (n.side ?? 'b')">{{ locale.lt(n.label) }}</span>
          } @else {
            <span class="label">{{ locale.lt(n.label) }}</span>
            @if (n.note) {
              <span class="note">{{ locale.lt(n.note) }}</span>
            }
          }
        </div>
      }
    </div>
  `,
  styles: [
    DIAGRAM_STYLES,
    `
      :host { container-type: inline-size; max-width: 480px; margin: 0 auto; }
      .canvas { position: relative; width: 100%; font-size: clamp(10.5px, 3.75cqw, 14.5px); }
      svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
      .node, .zone { position: absolute; transform: translate(-50%, -50%); }
      .node { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 1px 4px; line-height: 1.18; white-space: pre-line; }
      .node.later { transform: translate(-50%, -50%) scale(0.9); }
      .as-circle, .as-dot { border-radius: 50%; }
      .as-circle { padding: 0; }
      .as-db { border-radius: 50% / 12px; border-top-width: 4px; }
      .as-dot { padding: 0; background: var(--tone); transition: opacity 0.35s, box-shadow 0.35s; }
      .as-dot.lit { box-shadow: 0 0 0 5px color-mix(in srgb, var(--tone) 30%, transparent); }
      .as-text { transition: opacity 0.35s; color: var(--text); }
      .as-text .label { font-weight: 500; }
      .as-text.lit .label { font-weight: 700; color: var(--tone); }
      .beside { position: absolute; white-space: nowrap; line-height: 1.1; }
      .side-b { top: 100%; margin-top: 3px; }
      .side-t { bottom: 100%; margin-bottom: 3px; }
      .side-l { right: 100%; margin-right: 5px; }
      .side-r { left: 100%; margin-left: 5px; }
      .lit .beside { font-weight: 700; }
      .zone {
        border: 1.5px dashed color-mix(in srgb, var(--tone) 60%, var(--bg-elev)); border-radius: 10px;
        background: color-mix(in srgb, var(--tone) 6%, var(--bg-elev)); text-align: center; padding-top: 3px; line-height: 1.2;
        transition: opacity 0.35s, box-shadow 0.35s;
      }
      .zone.lit { border-color: var(--tone); background: color-mix(in srgb, var(--tone) 14%, var(--bg-elev)); }
      .edge { transition: opacity 0.35s; }
      .edge path { fill: none; stroke: var(--tone); stroke-width: 1.6; }
      .edge polygon, .edge circle { fill: var(--tone); }
      .edge.lit path { stroke-width: 2.6; }
      .dashed { stroke-dasharray: 5 4; }
      .shape { fill: none; stroke: var(--tone); stroke-width: 1.6; transition: opacity 0.35s; }
      .shape.fill { fill: color-mix(in srgb, var(--tone) 18%, transparent); }
      .shape.lit { stroke-width: 2.6; }
      .edge-label {
        position: absolute; transform: translate(-50%, -50%); padding: 0 3px; border-radius: 4px; background: var(--bg-elev);
        font-size: 0.9em; line-height: 1.12; text-align: center; white-space: pre-line; width: max-content; max-width: 45%; transition: opacity 0.35s;
      }
      .edge-label.lit { font-weight: 700; color: var(--tone); }
      .edge-label.later { transform: translate(-50%, -50%); }
    `,
  ],
})
export class GraphView {
  protected readonly state = inject(DiagramState);
  protected readonly locale = inject(LocaleService);
  readonly d = input.required<GraphDiagram>();
  /** Off when the learner prefers reduced motion: SVG animation ignores the CSS setting. */
  readonly animate = input(true);

  protected readonly width = DIAGRAM_WIDTH;
  protected readonly zones = computed(() => this.d().nodes.filter((n) => n.shape === 'zone'));
  protected readonly nodes = computed(() => this.d().nodes.filter((n) => n.shape !== 'zone'));
  protected readonly edges = computed(() => {
    const byId = new Map(this.d().nodes.map((n) => [n.id, n]));
    return (this.d().edges ?? []).flatMap((edge) => {
      const from = byId.get(edge.from);
      const to = byId.get(edge.to);
      return from && to ? [{ edge, geo: edgeGeometry(edge, from, to) }] : [];
    });
  });

  protected place(n: GraphNode): Record<string, string> {
    const [w, h] = nodeSize(n);
    const height = this.d().height;
    return {
      left: `${(n.x / this.width) * 100}%`,
      top: `${(n.y / height) * 100}%`,
      width: `${(w / this.width) * 100}%`,
      height: `${(h / height) * 100}%`,
    };
  }
}
