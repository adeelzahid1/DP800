import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { DiagramTone, TableDiagram } from '../../core/models/diagram.models';
import { LocaleService } from '../../core/services/locale.service';
import { DIAGRAM_STYLES } from './diagram-styles';
import { DiagramState } from './diagram-state';

/** Small tables whose rows, columns and cells light up; several tables are joined by an arrow. */
@Component({
  selector: 'app-table-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tables" [class.stacked]="d().stacked">
      @for (t of d().tables; track t.id; let first = $first) {
        @if (!first) {
          <div class="between">
            @if (d().arrow) {
              <span>{{ locale.lt(d().arrow) }}</span>
              <span class="glyph"></span>
            }
          </div>
        }
        <div class="tbl">
          @if (t.title) {
            <p class="cap" [class.unseen]="state.isLater(t.id)">{{ locale.lt(t.title) }}</p>
          }
          <table>
            <thead>
              <tr>
                @for (c of t.columns; track $index; let k = $index) {
                  <th [class]="state.classes(tone(t.id + '.c' + (k + 1)), t.id + '.c' + (k + 1), t.id)">{{ locale.lt(c) }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of t.rows; track $index; let r = $index) {
                <tr>
                  @for (cell of row; track $index; let k = $index) {
                    <td [class]="cellClasses(t.id, r + 1, k + 1)" [class.code]="hasLongWord(locale.lt(cell))">{{ locale.lt(cell) }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: [
    DIAGRAM_STYLES,
    `
      :host { container-type: inline-size; }
      .tables { display: flex; flex-direction: column; align-items: center; gap: 8px; }
      .tbl { max-width: 100%; }
      .cap { margin: 0 0 4px; font-weight: 600; font-size: 0.8rem; text-align: center; transition: opacity 0.35s; }
      .unseen { opacity: 0; }
      table { border-collapse: separate; border-spacing: 2px; margin: 0 auto; font-size: 0.8rem; }
      th, td {
        padding: 4px 8px; text-align: left; line-height: 1.25; border-radius: 4px; white-space: pre-line; overflow-wrap: break-word;
        transition: opacity 0.35s, transform 0.35s, background-color 0.35s, box-shadow 0.35s;
      }
      /* Only text without spaces may break inside a word; other columns keep theirs whole. */
      .code { overflow-wrap: anywhere; }
      th { background: color-mix(in srgb, var(--tone) 22%, var(--bg-elev)); font-weight: 700; }
      td { background: var(--bg-sunken); }
      td:not(.tone-plain) { background: color-mix(in srgb, var(--tone) 16%, var(--bg-elev)); }
      .lit { box-shadow: inset 0 0 0 2px var(--tone); }
      td.lit { background: color-mix(in srgb, var(--tone) 24%, var(--bg-elev)); font-weight: 600; }
      .between { display: flex; flex-direction: column; align-items: center; font-size: 0.76rem; color: var(--text-dim); text-align: center; line-height: 1.2; }
      .glyph::after { content: '↓'; font-size: 1.3rem; line-height: 1; color: var(--primary); }
      @container (max-width: 380px) {
        table { font-size: 0.75rem; }
        th, td { padding: 4px 5px; }
      }
      @container (max-width: 290px) {
        table { font-size: 0.7rem; }
        th, td { padding: 4px; }
      }
      @container (min-width: 600px) {
        .tables:not(.stacked) { flex-direction: row; justify-content: center; gap: 12px; }
        .tables:not(.stacked) .between { max-width: 110px; }
        .tables:not(.stacked) .glyph::after { content: '→'; }
      }
    `,
  ],
})
export class TableView {
  protected readonly state = inject(DiagramState);
  protected readonly locale = inject(LocaleService);
  readonly d = input.required<TableDiagram>();

  protected tone(...ids: string[]): DiagramTone | undefined {
    const tones = this.d().tones;
    const id = ids.find((x) => tones?.[x]);
    return id ? tones?.[id] : undefined;
  }

  protected hasLongWord(text: string): boolean {
    return text.split(/\s+/).some((w) => w.length > 14);
  }

  protected cellClasses(table: string, row: number, col: number): string {
    const r = `${table}.r${row}`;
    const c = `${table}.c${col}`;
    const cell = `${r}.c${col}`;
    return this.state.classes(this.tone(cell, r, c), cell, r, c, table);
  }
}
