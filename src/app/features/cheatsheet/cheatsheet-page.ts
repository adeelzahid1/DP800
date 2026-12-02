import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Lesson, LocalizedText } from '../../core/models/content.models';
import { ContentService } from '../../core/services/content.service';
import { LocaleService } from '../../core/services/locale.service';
import { lessonUnits, markNumbers, plainText } from '../../core/utils/cheatsheet';
import { renderRichText } from '../../core/utils/highlight';
import { parseDateInput } from '../../core/utils/study-plan';
import { findTextRanges } from '../../core/utils/text-ranges';
import { CodeBlock } from '../../shared/code-block';
import { Loader } from '../../shared/loader';

interface Line {
  /** Plain text (markup stripped) for searching. */
  text: string;
  /** Key fact: contains a bold term, code or a number. */
  key: boolean;
  html: SafeHtml;
}

interface Snippet {
  heading: string;
  code: string;
  lang: string;
}

interface SubSheet {
  id: string;
  title: string;
  preview: boolean;
  previewNote: string;
  verified: string | null;
  tips: Line[];
  facts: { heading: string; lines: Line[] }[];
  snippets: Snippet[];
}

interface TopicSheet {
  id: string;
  title: string;
  subs: SubSheet[];
}

interface DomainSheet {
  id: string;
  title: string;
  weight: string | null;
  topics: TopicSheet[];
}

type Detail = 'full' | 'key' | 'tips';

/** Collapsed domains ('d-<id>') and subtopics, remembered per browser. */
const COLLAPSE_KEY = 'dp800.cheatsheet.collapsed.v1';
const NONE: ReadonlySet<string> = new Set();
const MIN_QUERY = 2;

function loadCollapsed(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSE_KEY);
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

/** The CSS Custom Highlight API, where the browser has it. */
function highlights(): HighlightRegistry | null {
  return typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined'
    ? CSS.highlights
    : null;
}

/** Smooth for short moves; long jumps are instant rather than a blur of text. */
function scrollBehavior(distance: number): ScrollBehavior {
  return Math.abs(distance) > window.innerHeight * 2 || matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth';
}

/**
 * Cheat sheet built entirely from the lessons: every subtopic's exam tips, the
 * fact-bearing lines of every lesson section (verbatim) and every code sample.
 * Nothing is re-written here, so it stays as verified as the lessons themselves.
 *
 * Navigation aids: a contents list with scroll-spy (side panel, or a drawer on
 * small screens), a sticky toolbar, search with highlighted matches and
 * next/previous, and collapsible domains/subtopics.
 */
@Component({
  selector: 'app-cheatsheet-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [RouterLink, CodeBlock, Loader],
  templateUrl: './cheatsheet-page.html',
  styleUrl: './cheatsheet-page.css',
  host: {
    '(window:scroll)': 'onScroll()',
    '(window:resize)': 'onScroll()',
    '(document:keydown)': 'onKey($event)',
    '[style.--cs-topbar.px]': 'topbarH()',
    '[style.--cs-sticky.px]': 'topbarH() + controlsH()',
  },
})
export class CheatsheetPage {
  protected readonly locale = inject(LocaleService);
  private readonly content = inject(ContentService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  private readonly lessons = signal<Map<string, Lesson> | null>(null);

  /** The whole sheet in the current language. */
  protected readonly sheet = computed<DomainSheet[]>(() => {
    const manifest = this.content.manifest();
    const byId = this.lessons();
    if (!manifest || !byId) return [];
    this.locale.locale(); // rebuild when the language changes
    return manifest.domains.map((d) => ({
      id: d.id,
      title: this.locale.lt(d.title),
      weight: d.lessonOnly ? null : `${d.weightLow}–${d.weightHigh}%`,
      topics: d.topics.map((t) => ({
        id: t.id,
        title: this.locale.lt(t.title),
        subs: t.subtopics
          .map((s) => byId.get(s.id))
          .filter((l): l is Lesson => !!l)
          .map((l) => this.buildSub(l)),
      })),
    }));
  });

  /** What's typed in the search box … */
  protected readonly query = signal('');
  /** … and what the sheet is filtered by (debounced while typing). */
  private readonly appliedQuery = signal('');
  /** Search starts at two characters — a single letter matches nearly every line. */
  private readonly normalizedQuery = computed(() => {
    const q = plainText(this.appliedQuery()).trim().toLowerCase();
    return q.length >= MIN_QUERY ? q : '';
  });
  protected readonly searching = computed(() => this.normalizedQuery().length > 0);

  protected readonly detail = signal<Detail>('full');
  protected readonly showSyntax = signal(false);
  protected readonly domainFilter = signal('all');
  protected readonly filtersOpen = signal(false);
  protected readonly tocOpen = signal(false);

  private readonly collapsed = signal<Set<string>>(loadCollapsed());
  /** Searching shows every match, so nothing is collapsed meanwhile. */
  protected readonly collapsedNow = computed<ReadonlySet<string>>(() =>
    this.searching() ? NONE : this.collapsed(),
  );
  protected readonly anyExpanded = computed(() => {
    const c = this.collapsed();
    return this.visible().some(
      (d) => !c.has('d-' + d.id) && d.topics.some((t) => t.subs.some((s) => !c.has(s.id))),
    );
  });

  /** Subtopic currently at the top of the reading area (scroll-spy). */
  protected readonly activeId = signal<string | null>(null);
  protected readonly showTop = signal(false);

  protected readonly matchCount = signal(0);
  protected readonly currentMatch = signal(-1);
  protected readonly matchesBySub = signal<ReadonlyMap<string, number>>(new Map());
  protected readonly matchLabel = computed(() => {
    const n = this.matchCount();
    const i = this.currentMatch();
    if (n === 0) return this.locale.t('cs.noMatches');
    if (i >= 0) return this.locale.t('cs.matchPos').replace('{i}', '' + (i + 1)).replace('{n}', '' + n);
    return this.locale.t('cs.matches').replace('{n}', '' + n).replace('{s}', '' + this.matchesBySub().size);
  });

  /** Heights of the app's sticky top bar and this page's sticky toolbar. */
  protected readonly topbarH = signal(0);
  protected readonly controlsH = signal(0);

  private readonly main = viewChild<ElementRef<HTMLElement>>('main');
  private readonly controls = viewChild<ElementRef<HTMLElement>>('controls');
  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly toc = viewChild<ElementRef<HTMLElement>>('toc');
  private readonly tocBtn = viewChild<ElementRef<HTMLButtonElement>>('tocBtn');

  private ranges: Range[] = [];
  private scrollFrame = 0;

  protected readonly totals = computed(() => {
    const t = { subs: 0, tips: 0, lines: 0, key: 0, snippets: 0 };
    for (const d of this.sheet())
      for (const tp of d.topics)
        for (const s of tp.subs) {
          t.subs++;
          t.tips += s.tips.length;
          for (const g of s.facts) {
            t.lines += g.lines.length;
            t.key += g.lines.filter((l) => l.key).length;
          }
          t.snippets += s.snippets.length;
        }
    return t;
  });

  /**
   * The sheet after the detail level, domain filter and search. A subtopic
   * whose title matches the search shows in full (for the chosen detail level).
   */
  protected readonly visible = computed<DomainSheet[]>(() => {
    const q = this.normalizedQuery();
    const dom = this.domainFilter();
    const detail = this.detail();
    const syntax = this.showSyntax();
    const hit = (l: Line) => !q || l.text.toLowerCase().includes(q);
    const out: DomainSheet[] = [];
    for (const d of this.sheet()) {
      if (dom !== 'all' && d.id !== dom) continue;
      const topics: TopicSheet[] = [];
      for (const t of d.topics) {
        const subs: SubSheet[] = [];
        for (const s0 of t.subs) {
          const s: SubSheet =
            detail === 'full'
              ? s0
              : {
                  ...s0,
                  facts:
                    detail === 'tips'
                      ? []
                      : s0.facts
                          .map((g) => ({ heading: g.heading, lines: g.lines.filter((l) => l.key) }))
                          .filter((g) => g.lines.length > 0),
                };
          if (!q || plainText(s.title).toLowerCase().includes(q)) {
            subs.push(s);
            continue;
          }
          const tips = s.tips.filter(hit);
          const facts = s.facts
            .map((g) => ({ heading: g.heading, lines: g.lines.filter(hit) }))
            .filter((g) => g.lines.length > 0);
          // Code only counts as a match while it's shown.
          const snippets = syntax ? s.snippets.filter((c) => c.code.toLowerCase().includes(q)) : [];
          if (tips.length || facts.length || snippets.length) subs.push({ ...s, tips, facts, snippets });
        }
        if (subs.length) topics.push({ ...t, subs });
      }
      if (topics.length) out.push({ ...d, topics });
    }
    return out;
  });

  constructor() {
    // Load the lessons once; the sheet itself is a computed so it follows the
    // current language (locale.lt / locale.t are read inside it).
    effect(() => {
      const manifest = this.content.manifest();
      if (!manifest) return;
      const refs = this.content.subtopicRefs();
      Promise.all(refs.map((r) => this.content.getLesson(r.subtopic)))
        .then((lessons) => {
          this.lessons.set(new Map(lessons.map((l) => [l.subtopic, l])));
          this.loading.set(false);
        })
        .catch((e: unknown) => {
          this.error.set(e instanceof Error ? e.message : String(e));
          this.loading.set(false);
        });
    });

    // Debounce the search while typing; clearing applies at once.
    effect((onCleanup) => {
      const q = this.query();
      if (!q.trim()) {
        this.appliedQuery.set('');
        return;
      }
      const id = setTimeout(() => this.appliedQuery.set(q), 180);
      onCleanup(() => clearTimeout(id));
    });

    effect(() => {
      const ids = [...this.collapsed()];
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify(ids));
      } catch {
        // storage unavailable — collapsing still works for this visit
      }
    });

    // After the sheet re-renders: find and paint search matches, refresh scroll-spy.
    effect(() => {
      this.visible();
      this.collapsedNow();
      this.normalizedQuery();
      this.main();
      untracked(() => afterNextRender(() => this.refreshMatches(), { injector: this.injector }));
    });

    // Keep the active entry visible inside the (scrollable) contents list.
    effect(() => {
      this.activeId();
      untracked(() => afterNextRender(() => this.revealTocItem(), { injector: this.injector }));
    });

    // Track the sticky bars' heights for offsets (scroll-spy, jumps, sticky panel).
    afterNextRender(() => {
      const topbar = document.querySelector<HTMLElement>('.topbar');
      const measure = () => {
        this.topbarH.set(topbar?.offsetHeight ?? 0);
        this.controlsH.set(this.controls()?.nativeElement.offsetHeight ?? 0);
      };
      measure();
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
      if (topbar) ro?.observe(topbar);
      const bar = this.controls()?.nativeElement;
      if (bar) ro?.observe(bar);
      this.destroyRef.onDestroy(() => ro?.disconnect());
    });

    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.scrollFrame);
      highlights()?.delete('cs-match');
      highlights()?.delete('cs-current');
    });
  }

  // ----- search -----

  private refreshMatches(): void {
    const hl = highlights();
    hl?.delete('cs-match');
    hl?.delete('cs-current');
    const q = this.normalizedQuery();
    const main = this.main()?.nativeElement;
    this.ranges = q && main ? findTextRanges(main, q) : [];
    const bySub = new Map<string, number>();
    for (const r of this.ranges) {
      const el = r.startContainer.parentElement?.closest<HTMLElement>('[data-sub]');
      const id = el?.dataset['sub'];
      if (id) bySub.set(id, (bySub.get(id) ?? 0) + 1);
    }
    if (hl && this.ranges.length) {
      const all = new Highlight();
      for (const r of this.ranges) all.add(r);
      hl.set('cs-match', all);
    }
    this.matchCount.set(this.ranges.length);
    this.matchesBySub.set(bySub);
    this.currentMatch.set(-1);
    this.updateScrollState();
  }

  /** Go to the next (1) or previous (-1) match, wrapping around. */
  protected step(dir: 1 | -1): void {
    const n = this.ranges.length;
    if (n === 0) return;
    const cur = this.currentMatch();
    const next = cur < 0 ? (dir > 0 ? 0 : n - 1) : (cur + dir + n) % n;
    this.currentMatch.set(next);
    const range = this.ranges[next];
    const hl = highlights();
    if (hl) {
      const current = new Highlight(range);
      current.priority = 1;
      hl.set('cs-current', current);
    }
    const offset = range.getBoundingClientRect().top - (this.topbarH() + this.controlsH() + 48);
    window.scrollTo({ top: Math.max(0, window.scrollY + offset), behavior: scrollBehavior(offset) });
  }

  protected onSearchKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.step(event.shiftKey ? -1 : 1);
    } else if (event.key === 'Escape' && this.query()) {
      event.preventDefault();
      this.query.set('');
    }
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.tocOpen()) {
      this.closeToc();
      return;
    }
    const t = event.target as HTMLElement;
    const typing =
      t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;
    if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      this.searchBox()?.nativeElement.focus();
    }
  }

  // ----- collapse -----

  protected toggle(id: string): void {
    this.collapsed.update((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  protected toggleAll(): void {
    if (this.anyExpanded()) {
      const ids = new Set(this.collapsed());
      for (const d of this.sheet()) for (const t of d.topics) for (const s of t.subs) ids.add(s.id);
      this.collapsed.set(ids);
    } else {
      this.collapsed.set(new Set());
    }
  }

  // ----- contents & scrolling -----

  protected openToc(): void {
    this.tocOpen.set(true);
    afterNextRender(
      () => this.toc()?.nativeElement.querySelector<HTMLElement>('.cs-toc-sub.active, .cs-toc-domain')?.focus(),
      { injector: this.injector },
    );
  }

  protected closeToc(): void {
    this.tocOpen.set(false);
    this.tocBtn()?.nativeElement.focus();
  }

  protected jumpToSub(subId: string, domainId: string): void {
    this.expand([subId, 'd-' + domainId]);
    this.jump('cs-s-' + subId);
  }

  protected jumpToDomain(domainId: string): void {
    this.expand(['d-' + domainId]);
    this.jump('cs-d-' + domainId);
  }

  private expand(ids: string[]): void {
    if (!ids.some((id) => this.collapsed().has(id))) return;
    this.collapsed.update((s) => {
      const next = new Set(s);
      for (const id of ids) next.delete(id);
      return next;
    });
  }

  private jump(elementId: string): void {
    this.tocOpen.set(false);
    afterNextRender(
      () => {
        const el = document.getElementById(elementId);
        if (!el) return;
        const distance = el.getBoundingClientRect().top - (this.topbarH() + this.controlsH());
        el.scrollIntoView({ block: 'start', behavior: scrollBehavior(distance) });
        const target = el.matches('.cs-sub') ? el : el.querySelector<HTMLElement>('.cs-toggle');
        target?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  protected toTop(): void {
    window.scrollTo({ top: 0, behavior: scrollBehavior(window.scrollY) });
    this.searchBox()?.nativeElement.focus({ preventScroll: true });
  }

  protected onScroll(): void {
    if (this.scrollFrame) return;
    this.scrollFrame = requestAnimationFrame(() => {
      this.scrollFrame = 0;
      this.updateScrollState();
    });
  }

  private updateScrollState(): void {
    this.showTop.set(window.scrollY > 900);
    const main = this.main()?.nativeElement;
    if (!main) return;
    const subs = main.querySelectorAll<HTMLElement>('.cs-sub');
    if (subs.length === 0) {
      this.activeId.set(null);
      return;
    }
    const line = this.topbarH() + this.controlsH() + 24;
    let active = subs[0];
    for (const el of subs) {
      if (el.getBoundingClientRect().top > line) break;
      active = el;
    }
    // Scrolled to the very bottom: the last subtopic is the one being read.
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      active = subs[subs.length - 1];
    }
    this.activeId.set(active.dataset['sub'] ?? null);
  }

  private revealTocItem(): void {
    const toc = this.toc()?.nativeElement;
    const item = toc?.querySelector<HTMLElement>('.cs-toc-sub.active');
    if (!toc || !item || toc.scrollHeight <= toc.clientHeight) return;
    const box = toc.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    if (r.top < box.top + 40 || r.bottom > box.bottom - 40) {
      toc.scrollTop += r.top - box.top - box.height / 3;
    }
  }

  private line(text: string, key = true): Line {
    // renderRichText escapes its input and only emits known-safe tags.
    return { text: plainText(text), key, html: this.sanitizer.bypassSecurityTrustHtml(markNumbers(renderRichText(text))) };
  }

  private buildSub(l: Lesson): SubSheet {
    const sections = [...(l.prerequisiteRecap ?? []), ...l.sections];
    const lt = (t: LocalizedText) => this.locale.lt(t);
    const day = parseDateInput(l.lastVerified);
    let verified: string | null = null;
    if (day !== undefined && l.lastVerified) {
      const [y, m] = l.lastVerified.split('-').map(Number);
      const month = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
      verified = this.locale.t('study.verified').replace('{d}', month);
    }
    return {
      id: l.subtopic,
      title: lt(l.title),
      preview: l.status === 'preview',
      previewNote: l.previewNote ? lt(l.previewNote) : '',
      verified,
      tips: l.examTips.map((t) => this.line(lt(t))),
      facts: sections
        .map((s) => ({
          heading: lt(s.heading),
          lines: lessonUnits(lt(s.body)).map((u) => this.line(u.text, u.key)),
        }))
        .filter((g) => g.lines.length > 0),
      snippets: sections
        .filter((s) => !!s.code)
        .map((s) => ({ heading: lt(s.heading), code: s.code!, lang: s.codeLang ?? 'sql' })),
    };
  }

  protected print(): void {
    window.print();
  }
}
