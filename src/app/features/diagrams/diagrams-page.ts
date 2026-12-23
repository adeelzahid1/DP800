import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Lesson, LocalizedText } from '../../core/models/content.models';
import { Diagram as DiagramData } from '../../core/models/diagram.models';
import { ContentService, SubtopicRef } from '../../core/services/content.service';
import { LocaleService } from '../../core/services/locale.service';
import { inLessonOrder, libraryRefs, matchesQuery } from '../../core/utils/diagram-library';
import { Diagram } from '../../shared/diagram/diagram';
import { Loader } from '../../shared/loader';

interface CatalogRow {
  ref: SubtopicRef;
  diagrams: DiagramData[];
}

interface SectionGroup {
  section: number;
  heading: LocalizedText | null;
  diagrams: DiagramData[];
}

/**
 * The diagram library. Without a subtopic: a searchable list of every diagram by
 * lesson. With one: all diagrams of that lesson with their written explanation.
 * `?f=ai` (or a domain id) narrows both the list and the previous/next links.
 */
@Component({
  selector: 'app-diagrams-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Diagram, Loader],
  templateUrl: './diagrams-page.html',
  styleUrl: './diagrams-page.css',
})
export class DiagramsPage {
  protected readonly locale = inject(LocaleService);
  private readonly content = inject(ContentService);
  private readonly injector = inject(Injector);
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment, { initialValue: null });

  /** Route param: show the diagrams of one lesson. */
  readonly subtopicId = input<string>();
  /** Query param: "ai" or a domain id. */
  readonly f = input<string>();

  protected readonly query = signal('');
  protected readonly failed = signal(false);
  /** Diagrams by subtopic; filled for every lesson in the list, or for the one on screen. */
  private readonly loaded = signal<ReadonlyMap<string, DiagramData[]>>(new Map());
  private readonly lesson = signal<Lesson | null>(null);

  protected readonly filter = computed(() => this.f() || 'all');
  protected readonly filters = computed(() => [
    { id: 'all', label: this.locale.t('dl.all') },
    { id: 'ai', label: this.locale.t('dl.ai') },
    ...(this.content.manifest()?.domains ?? []).map((d) => ({ id: d.id, label: this.locale.lt(d.title) })),
  ]);
  private readonly refs = computed(() => libraryRefs(this.content.subtopicRefs(), this.filter()));

  // ----- one lesson -----

  protected readonly ref = computed(() => this.content.refById().get(this.subtopicId() ?? '') ?? null);
  protected readonly groups = computed<SectionGroup[] | null>(() => {
    const id = this.ref()?.subtopic.id;
    const diagrams = id ? this.loaded().get(id) : undefined;
    if (!diagrams) return null;
    const lesson = this.lesson()?.subtopic === id ? this.lesson() : null;
    const groups: SectionGroup[] = [];
    for (const d of inLessonOrder(diagrams)) {
      if (groups.at(-1)?.section !== d.section)
        groups.push({ section: d.section, heading: lesson?.sections[d.section]?.heading ?? null, diagrams: [] });
      groups.at(-1)?.diagrams.push(d);
    }
    return groups;
  });
  protected readonly prev = computed(() => this.neighbor(-1));
  protected readonly next = computed(() => this.neighbor(1));

  // ----- the list -----

  protected readonly rows = computed<CatalogRow[] | null>(() => {
    const loaded = this.loaded();
    const refs = this.refs();
    if (refs.some((r) => !loaded.has(r.subtopic.id)) || !this.content.manifest()) return null;
    const q = this.query();
    return refs
      .map((ref) => {
        const topic = ref.subtopic.title;
        const all = inLessonOrder(loaded.get(ref.subtopic.id) ?? []);
        return { ref, diagrams: all.filter((d) => matchesQuery(q, d.title.en, d.title.roman, topic.en, topic.roman)) };
      })
      .filter((row) => row.diagrams.length > 0);
  });
  protected readonly count = computed(() => (this.rows() ?? []).reduce((n, r) => n + r.diagrams.length, 0));

  constructor() {
    effect((onCleanup) => {
      const one = this.ref();
      const wanted = this.subtopicId() ? (one ? [one] : []) : this.refs();
      if (wanted.length === 0) return;
      let current = true;
      onCleanup(() => (current = false));
      this.failed.set(false);
      void Promise.all([
        Promise.all(wanted.map(async (r) => [r.subtopic.id, await this.content.getDiagrams(r.subtopic)] as const)),
        one ? this.content.getLesson(one.subtopic).catch(() => null) : null,
      ])
        .then(([entries, lesson]) => {
          if (!current) return;
          this.lesson.set(lesson);
          this.loaded.update((m) => new Map([...m, ...entries]));
        })
        .catch(() => current && this.failed.set(true));
    });
    // Another lesson, or back to the list: start at the top, not where the last page was scrolled to.
    effect(() => {
      this.subtopicId();
      if (!untracked(this.fragment)) window.scrollTo(0, 0);
    });
    // Deep link to one diagram (from the list): scroll there once it is on the page.
    effect(() => {
      const frag = this.fragment();
      if (!this.groups() || !frag?.startsWith('dg-')) return;
      untracked(() =>
        afterNextRender(
          () => {
            const el = document.getElementById(frag);
            el?.scrollIntoView({ block: 'start' });
            el?.focus({ preventScroll: true });
          },
          { injector: this.injector },
        ),
      );
    });
  }

  private neighbor(dir: 1 | -1): SubtopicRef | null {
    const refs = this.refs();
    const i = refs.findIndex((r) => r.subtopic.id === this.subtopicId());
    return i < 0 ? null : (refs[i + dir] ?? null);
  }

  protected countLabel(n: number): string {
    return this.locale.t('dl.count').replace('{n}', String(n));
  }

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }
}
