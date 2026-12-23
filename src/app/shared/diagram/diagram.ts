import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { Diagram as DiagramData } from '../../core/models/diagram.models';
import { LocaleService } from '../../core/services/locale.service';
import { stepDuration } from '../../core/utils/diagram';
import { RichText } from '../rich-text';
import { ActiveDiagram } from './active-diagram';
import { DecideView } from './decide-view';
import { DiagramState } from './diagram-state';
import { FlowView } from './flow-view';
import { GraphView } from './graph-view';
import { LanesView } from './lanes-view';
import { NestView } from './nest-view';
import { TableView } from './table-view';

let nextId = 0;

/** The diagram has to stay in view this long before it starts by itself. */
const AUTOPLAY_DELAY = 700;

/**
 * A diagram with its player. It plays once by itself when it scrolls into view
 * (never with reduced motion), then shows the whole picture with the takeaway;
 * the learner can play, pause and step through it at any time, or open the
 * written explanation with every step at once.
 */
@Component({
  selector: 'app-diagram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RichText, FlowView, LanesView, TableView, DecideView, NestView, GraphView],
  providers: [DiagramState],
  template: `
    @let d = diagram();
    <figure class="dg" [attr.aria-label]="locale.t('diagram.tag') + ': ' + locale.lt(d.title)">
      <div class="dg-title">
        <span class="dg-tag">{{ locale.t('diagram.tag') }}</span>
        <strong>{{ locale.lt(d.title) }}</strong>
      </div>

      <div class="stage" role="img" [attr.aria-label]="spoken()">
        @switch (d.kind) {
          @case ('flow') {
            <app-flow-view [d]="d" />
          }
          @case ('lanes') {
            <app-lanes-view [d]="d" />
          }
          @case ('table') {
            <app-table-view [d]="d" />
          }
          @case ('decide') {
            <app-decide-view [d]="d" />
          }
          @case ('nest') {
            <app-nest-view [d]="d" />
          }
          @case ('graph') {
            <app-graph-view [d]="d" [animate]="!reducedMotion" />
          }
        }
      </div>

      @if (explained()) {
        <!-- The whole explanation at once; the step on screen is marked. -->
        <div class="explain" [id]="explainId">
          <div class="takeaway" [class.on]="step() === -1"><app-rich-text [text]="d.summary" /></div>
          <ol>
            @for (s of d.steps; track $index; let i = $index) {
              <li [class.on]="step() === i"><app-rich-text [text]="s.text" /></li>
            }
          </ol>
        </div>
      } @else {
        <!-- Every text keeps its place in the same cell, so the page doesn't jump between steps. -->
        <div class="captions" aria-hidden="true">
          <div class="caption" [class.on]="step() === -1"><app-rich-text [text]="d.summary" /></div>
          @for (s of d.steps; track $index; let i = $index) {
            <div class="caption" [class.on]="step() === i"><app-rich-text [text]="s.text" /></div>
          }
        </div>
      }

      <div class="controls">
        <button type="button" class="btn btn-sm play" (click)="playing() ? pause() : play()">
          <span aria-hidden="true">{{ playing() ? '❚❚' : '▶' }}</span>
          {{ playing() ? locale.t('diagram.pause') : locale.t('diagram.play') }}
        </button>
        <button type="button" class="btn btn-sm" (click)="go(-1)" [attr.aria-label]="locale.t('diagram.prev')" [title]="locale.t('diagram.prev')">‹</button>
        <button type="button" class="btn btn-sm" (click)="go(1)" [attr.aria-label]="locale.t('diagram.next')" [title]="locale.t('diagram.next')">›</button>
        <span class="dots" aria-hidden="true">
          @for (s of d.steps; track $index; let i = $index) {
            <span class="dot" [class.on]="step() === i" [class.done]="i < step()"></span>
          }
        </span>
        @if (step() >= 0) {
          <span class="count">{{ stepLabel() }}</span>
          <button type="button" class="link" (click)="showAll()">{{ locale.t('diagram.all') }}</button>
        }
        <button
          type="button"
          class="link explain-btn"
          [attr.aria-expanded]="explained()"
          [attr.aria-controls]="explained() ? explainId : null"
          (click)="explained.set(!explained())"
        >
          {{ explained() ? locale.t('diagram.hideExplain') : locale.t('diagram.explain') }}
        </button>
      </div>
    </figure>
  `,
  styles: `
    :host { display: block; margin: 14px 0 18px; }
    .dg { margin: 0; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-elev); padding: 10px 10px 8px; }
    .dg-title { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; font-size: 0.95rem; line-height: 1.3; }
    .dg-tag {
      font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;
      color: var(--accent); border: 1px solid currentColor; border-radius: 999px; padding: 1px 8px;
    }
    .stage { padding: 4px 2px; }
    .captions {
      display: grid; margin-top: 12px; padding: 8px 10px; background: var(--bg-sunken); border-radius: 8px; font-size: 0.9rem;
    }
    .caption { grid-area: 1 / 1; visibility: hidden; opacity: 0; }
    .caption.on { visibility: visible; opacity: 1; transition: opacity 0.3s; }
    .captions ::ng-deep .rich-text p { margin: 0; }
    .explain { margin-top: 12px; padding: 8px 10px; background: var(--bg-sunken); border-radius: 8px; font-size: 0.9rem; }
    .explain ::ng-deep .rich-text p { margin: 0; }
    .explain ol { margin: 6px 0 0; padding-left: 1.7em; }
    .explain li, .takeaway { padding: 3px 6px; border-radius: 6px; transition: background-color 0.3s; }
    .explain li::marker { font-weight: 700; color: var(--text-dim); font-variant-numeric: tabular-nums; }
    .explain .on { background: color-mix(in srgb, var(--primary) 14%, transparent); }
    .explain-btn { margin-left: auto; }
    .controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 8px; min-height: 34px; }
    .play { min-width: 92px; justify-content: center; }
    .dots { display: inline-flex; gap: 5px; margin: 0 4px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; border: 1.5px solid var(--text-dim); transition: background-color 0.2s; }
    .dot.done { background: var(--text-dim); }
    .dot.on { background: var(--primary); border-color: var(--primary); }
    .count { font-size: 0.8rem; color: var(--text-dim); font-variant-numeric: tabular-nums; }
    .link { border: 0; background: none; padding: 4px; color: var(--primary); cursor: pointer; font-size: 0.82rem; text-decoration: underline; }
    @media print { .controls { display: none; } }
  `,
})
export class Diagram {
  readonly diagram = input.required<DiagramData>();
  /** Start with the written explanation (all steps as a list) instead of one caption at a time. */
  readonly explain = input(false);

  protected readonly locale = inject(LocaleService);
  private readonly state = inject(DiagramState);
  private readonly active = inject(ActiveDiagram);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly step = this.state.step;
  protected readonly playing = computed(() => this.active.current() === this);
  protected readonly explained = linkedSignal(() => this.explain());
  protected readonly explainId = `dg-explain-${nextId++}`;
  protected readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  private readonly inView = signal(false);
  /** It plays by itself once; after that, or once the learner takes over, only on request. */
  private readonly mayAutoplay = linkedSignal<DiagramData, boolean>({
    source: this.diagram,
    computation: () => !this.reducedMotion,
  });

  protected readonly stepLabel = computed(() =>
    this.locale
      .t('diagram.step')
      .replace('{n}', String(this.step() + 1))
      .replace('{m}', String(this.diagram().steps.length)),
  );

  /** The whole diagram in words, for screen readers. */
  protected readonly spoken = computed(() => {
    const d = this.diagram();
    const steps = d.steps.map((s, i) => `${i + 1}. ${this.locale.lt(s.text)}`);
    return [this.locale.lt(d.summary), ...steps].join(' ').replace(/[*`]/g, '');
  });

  constructor() {
    // A new diagram starts from the whole picture.
    effect(() => {
      this.state.steps.set(this.diagram().steps);
      this.state.step.set(-1);
      untracked(() => this.pause());
    });
    // While playing, move on when the current text has had its reading time.
    effect((onCleanup) => {
      if (!this.playing()) return;
      const text = this.diagram().steps[this.step()]?.text;
      const id = setTimeout(() => this.advance(), stepDuration(this.locale.lt(text)));
      onCleanup(() => clearTimeout(id));
    });
    // Play once when in view and no other diagram is playing.
    effect((onCleanup) => {
      if (!this.inView() || !this.mayAutoplay() || this.active.current() !== null) return;
      const id = setTimeout(() => {
        // Two diagrams in view wait equally long: the first one plays, the other waits for its turn.
        if (this.active.current() === null) this.play();
      }, AUTOPLAY_DELAY);
      onCleanup(() => clearTimeout(id));
    });
    // Nobody watches a diagram that has scrolled away.
    effect(() => {
      if (!this.inView() && untracked(this.playing)) this.showAll();
    });
    afterNextRender(() => this.watchViewport());
    inject(DestroyRef).onDestroy(() => {
      this.observer?.disconnect();
      this.active.release(this);
    });
  }

  private observer: IntersectionObserver | null = null;

  private watchViewport(): void {
    if (!('IntersectionObserver' in window)) return;
    this.observer = new IntersectionObserver(
      ([e]) => {
        // Mostly visible, or (when taller than the screen) filling most of it.
        const filled = e.intersectionRect.height / (e.rootBounds?.height || Infinity);
        this.inView.set(e.intersectionRatio >= 0.7 || filled >= 0.6);
      },
      { threshold: [0, 0.2, 0.4, 0.5, 0.6, 0.7, 0.8, 1] },
    );
    this.observer.observe(this.el.nativeElement);
  }

  protected play(): void {
    this.mayAutoplay.set(false);
    if (this.step() < 0) this.step.set(0);
    this.active.claim(this);
  }

  protected pause(): void {
    this.active.release(this);
  }

  /** One step back or forward; past either end the whole diagram is shown. */
  protected go(by: 1 | -1): void {
    this.mayAutoplay.set(false);
    this.pause();
    const count = this.diagram().steps.length + 1;
    this.step.update((s) => ((s + 1 + by + count) % count) - 1);
  }

  protected showAll(): void {
    this.mayAutoplay.set(false);
    this.pause();
    this.step.set(-1);
  }

  private advance(): void {
    if (this.step() + 1 < this.diagram().steps.length) this.step.update((s) => s + 1);
    else this.showAll();
  }
}
