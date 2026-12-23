import { ChangeDetectionStrategy, Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Diagram as DiagramData } from '../../core/models/diagram.models';
import { Diagram } from './diagram';

const flow = (id: string): DiagramData => ({
  id,
  section: 0,
  kind: 'flow',
  title: { en: id },
  summary: { en: 'The whole picture' },
  nodes: [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
  ],
  steps: [
    { text: { en: 'First step' }, on: ['a'] },
    { text: { en: 'Second step' }, on: ['b'] },
  ],
});

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Diagram],
  template: `
    @for (d of diagrams; track d.id) {
      <app-diagram [diagram]="d" />
    }
  `,
})
class TwoDiagrams {
  protected readonly diagrams = [flow('one'), flow('two')];
}

/** Reports every observed element as fully visible. */
class AllVisibleObserver {
  constructor(private readonly callback: IntersectionObserverCallback) {}
  observe(target: Element): void {
    const rect = target.getBoundingClientRect();
    const entry = { target, intersectionRatio: 1, intersectionRect: rect, rootBounds: null };
    this.callback([entry as unknown as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
  disconnect(): void {
    // Nothing to release.
  }
}

describe('Diagram autoplay', () => {
  const original = window.IntersectionObserver;

  beforeEach(() => {
    window.IntersectionObserver = AllVisibleObserver as unknown as typeof IntersectionObserver;
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });
  afterEach(() => (window.IntersectionObserver = original));

  it('plays one of two visible diagrams and leaves the other on the whole picture', async () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return pending('autoplay is off with reduced motion');
    const fixture = TestBed.createComponent(TwoDiagrams);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 1000));
    await fixture.whenStable();

    const texts = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.caption.on')].map((e) =>
      e.textContent?.trim(),
    );
    expect(texts).toEqual(['First step', 'The whole picture']);
  });
});
