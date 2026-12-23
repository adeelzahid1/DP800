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
  viewChildren,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  CaseStudy,
  Difficulty,
  Lesson,
  Question,
  QuestionBank,
  QuestionType,
} from '../../core/models/content.models';
import { Diagram as DiagramData } from '../../core/models/diagram.models';
import { ContentService, SubtopicRef } from '../../core/services/content.service';
import { LocaleService } from '../../core/services/locale.service';
import { ProgressService } from '../../core/services/progress.service';
import { ShortcutsService } from '../../core/services/shortcuts.service';
import { groupBySection } from '../../core/utils/diagram';
import { createRng, shuffled } from '../../core/utils/rng';
import { parseDateInput } from '../../core/utils/study-plan';
import { CodeBlock } from '../../shared/code-block';
import { Diagram } from '../../shared/diagram/diagram';
import { RichText } from '../../shared/rich-text';
import { QuestionCard } from './questions/question-card';
import { TopicTree } from './topic-tree';
import { Loader } from '../../shared/loader';

const ALL_TYPES: QuestionType[] = [
  'single',
  'multiple',
  'dragdrop-order',
  'dragdrop-match',
  'yesno',
  'dropdown',
];

type TriState = 'any' | 'yes' | 'no';

/** Question cards rendered immediately, then added per frame. */
const FIRST_BATCH = 6;
const NEXT_BATCH = 8;

@Component({
  selector: 'app-study-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RichText, CodeBlock, Diagram, QuestionCard, TopicTree, Loader],
  host: {
    '(document:keydown)': 'onKey($event)',
  },
  templateUrl: './study-page.html',
  styleUrl: './study-page.css',
})
export class StudyPage {
  protected readonly locale = inject(LocaleService);
  protected readonly content = inject(ContentService);
  protected readonly progress = inject(ProgressService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  protected readonly shortcuts = inject(ShortcutsService);
  /** `#q-<questionId>` from search results: jump to that question once loaded. */
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment, { initialValue: null });

  /** Route param (component input binding). */
  readonly subtopicId = input<string>();

  protected readonly lesson = signal<Lesson | null>(null);
  protected readonly bank = signal<QuestionBank | null>(null);
  private readonly diagrams = signal<DiagramData[]>([]);
  protected readonly diagramsBySection = computed(() => groupBySection(this.diagrams()));
  protected readonly loading = signal(true);
  protected readonly drawerOpen = signal(false);
  protected readonly currentIndex = signal(0);

  // ----- filters -----
  protected readonly fDifficulty = signal<Set<Difficulty>>(new Set());
  protected readonly fTypes = signal<Set<QuestionType>>(new Set());
  protected readonly fRead = signal<TriState>('any');
  protected readonly fAttempted = signal<TriState>('any');
  protected readonly fCorrect = signal<TriState>('any');
  protected readonly fBookmarked = signal(false);
  protected readonly allTypes = ALL_TYPES;
  protected readonly allDiffs: Difficulty[] = ['easy', 'medium', 'hard'];

  // ----- practice session -----
  protected readonly customCount = signal(15);
  protected readonly sessionRandom = signal(false);
  /** Frozen question list for the running session; null = browse mode. */
  protected readonly session = signal<Question[] | null>(null);

  private readonly cards = viewChildren(QuestionCard);

  protected readonly ref = computed<SubtopicRef | null>(() => {
    const id = this.subtopicId();
    if (!id) return null;
    return this.content.refById().get(id) ?? null;
  });

  protected readonly prevRef = computed(() => {
    const id = this.subtopicId();
    return id ? this.content.neighbor(id, -1) : null;
  });
  protected readonly nextRef = computed(() => {
    const id = this.subtopicId();
    return id ? this.content.neighbor(id, 1) : null;
  });

  protected readonly filteredQuestions = computed<Question[]>(() => {
    const bank = this.bank();
    if (!bank) return [];
    const prog = this.progress.progress();
    const diffs = this.fDifficulty();
    const types = this.fTypes();
    return bank.questions.filter((q) => {
      if (diffs.size > 0 && !diffs.has(q.difficulty)) return false;
      if (types.size > 0 && !types.has(q.type)) return false;
      const p = prog[q.id];
      if (this.fRead() !== 'any' && (p?.read ?? false) !== (this.fRead() === 'yes')) return false;
      const attempted = (p?.attempts ?? 0) > 0;
      if (this.fAttempted() !== 'any' && attempted !== (this.fAttempted() === 'yes')) return false;
      if (this.fCorrect() !== 'any') {
        if (!attempted) return false;
        if ((p?.lastCorrect ?? false) !== (this.fCorrect() === 'yes')) return false;
      }
      if (this.fBookmarked() && !(p?.bookmarked ?? false)) return false;
      return true;
    });
  });

  /** What is actually rendered: the frozen session, or the filtered bank. */
  protected readonly visibleQuestions = computed<Question[]>(
    () => this.session() ?? this.filteredQuestions(),
  );

  /**
   * Cards are rendered in batches so the first questions appear at once and a
   * 50-question bank doesn't block the page; always a prefix of
   * visibleQuestions(), so card indices stay aligned for keyboard navigation.
   */
  protected readonly renderLimit = signal(FIRST_BATCH);
  protected readonly renderedQuestions = computed<Question[]>(() => {
    const qs = this.visibleQuestions();
    const limit = this.renderLimit();
    return qs.length <= limit ? qs : qs.slice(0, limit);
  });

  protected readonly filtersActive = computed(
    () =>
      this.fDifficulty().size > 0 ||
      this.fTypes().size > 0 ||
      this.fRead() !== 'any' ||
      this.fAttempted() !== 'any' ||
      this.fCorrect() !== 'any' ||
      this.fBookmarked(),
  );

  constructor() {
    // Redirect to the first subtopic when none is selected.
    effect(() => {
      const id = this.subtopicId();
      const refs = this.content.subtopicRefs();
      if (!id && refs.length > 0) {
        void this.router.navigate(['/study', refs[0].subtopic.id], { replaceUrl: true });
      }
    });
    // Load lesson + bank when the subtopic changes.
    effect(() => {
      const ref = this.ref();
      if (!ref) return;
      this.loading.set(true);
      this.session.set(null);
      this.currentIndex.set(0);
      this.renderLimit.set(FIRST_BATCH);
      const sub = ref.subtopic;
      void Promise.all([
        this.content.getLesson(sub).catch(() => null),
        this.content.getBank(sub).catch(() => null),
        this.content.getDiagrams(sub).catch(() => []),
      ]).then(([lesson, bank, diagrams]) => {
        // Ignore stale loads after further navigation.
        if (this.ref()?.subtopic.id !== sub.id) return;
        this.lesson.set(lesson);
        this.bank.set(bank);
        this.diagrams.set(diagrams);
        this.loading.set(false);
      });
    });
    // Render the remaining cards a batch at a time, yielding between batches.
    effect((onCleanup) => {
      const total = this.visibleQuestions().length;
      const limit = this.renderLimit();
      if (this.loading() || limit >= total) return;
      const id = setTimeout(() => this.renderLimit.set(Math.min(total, limit + NEXT_BATCH)), 16);
      onCleanup(() => clearTimeout(id));
    });
    // Deep link to a lesson section (from flashcards): open the recap if needed, scroll there.
    effect(() => {
      const frag = this.fragment();
      if (this.loading() || !frag?.startsWith('sec-')) return;
      untracked(() =>
        afterNextRender(
          () => {
            const el = document.getElementById(frag);
            if (!el) return;
            const details = el.closest('details');
            if (details) details.open = true;
            el.scrollIntoView({ block: 'start' });
            el.focus({ preventScroll: true });
          },
          { injector: this.injector },
        ),
      );
    });
    // Deep link to a question (search results): render up to it, then scroll there.
    effect(() => {
      const frag = this.fragment();
      if (this.loading() || !frag?.startsWith('q-')) return;
      untracked(() => {
        const index = this.visibleQuestions().findIndex((q) => `q-${q.id}` === frag);
        if (index < 0) return;
        this.renderLimit.update((n) => Math.max(n, index + 1));
        this.currentIndex.set(index);
        afterNextRender(() => this.cards()[index]?.focusCard(), { injector: this.injector });
      });
    });
  }

  /** "Verified: Nov 2026" from a YYYY-MM-DD date, in the user's locale. */
  protected verifiedLabel(date: string | undefined): string | null {
    const day = parseDateInput(date);
    if (day === undefined || !date) return null;
    const [y, m] = date.split('-').map(Number);
    const month = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
    return this.locale.t('study.verified').replace('{d}', month);
  }

  protected caseFor(q: Question): CaseStudy | null {
    if (!q.caseId) return null;
    return this.bank()?.cases?.find((c) => c.id === q.caseId) ?? null;
  }

  // ----- filter helpers -----

  protected toggleDiff(d: Difficulty): void {
    this.fDifficulty.update((s) => {
      const next = new Set(s);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
    this.session.set(null);
  }

  protected toggleType(t: QuestionType): void {
    this.fTypes.update((s) => {
      const next = new Set(s);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
    this.session.set(null);
  }

  protected setTri(which: 'read' | 'attempted' | 'correct', event: Event): void {
    const v = (event.target as HTMLSelectElement).value as TriState;
    if (which === 'read') this.fRead.set(v);
    else if (which === 'attempted') this.fAttempted.set(v);
    else this.fCorrect.set(v);
    this.session.set(null);
  }

  protected clearFilters(): void {
    this.fDifficulty.set(new Set());
    this.fTypes.set(new Set());
    this.fRead.set('any');
    this.fAttempted.set('any');
    this.fCorrect.set('any');
    this.fBookmarked.set(false);
    this.session.set(null);
  }

  // ----- session -----

  protected readonly countChoice = signal<'10' | '20' | '50' | 'all' | 'custom'>('all');

  protected onCountChoice(event: Event): void {
    this.countChoice.set((event.target as HTMLSelectElement).value as never);
  }

  protected onCustomCount(event: Event): void {
    const n = Math.max(1, Number((event.target as HTMLInputElement).value) || 1);
    this.customCount.set(n);
  }

  protected startSession(): void {
    const rng = createRng(Date.now() % 2 ** 31);
    let qs = this.filteredQuestions().slice();
    if (this.sessionRandom()) qs = shuffled(qs, rng);
    const choice = this.countChoice();
    const n =
      choice === 'all' ? qs.length : choice === 'custom' ? this.customCount() : Number(choice);
    qs = qs.slice(0, Math.min(n, qs.length));
    this.session.set(qs);
    this.currentIndex.set(0);
  }

  protected endSession(): void {
    this.session.set(null);
  }

  protected resetTopicProgress(): void {
    const bank = this.bank();
    if (!bank) return;
    if (!confirm(this.locale.t('study.resetTopicConfirm'))) return;
    this.progress.resetQuestions(bank.questions.map((q) => q.id));
  }

  // ----- global toggles -----

  protected toggleGlobalAnswers(): void {
    const cur = this.progress.settings().showAnswers;
    this.progress.updateSettings({ showAnswers: !cur });
  }

  protected toggleGlobalExamples(): void {
    const cur = this.progress.settings().showExamples;
    this.progress.updateSettings({ showExamples: !cur });
  }

  protected toggleAutoRead(): void {
    const cur = this.progress.settings().autoMarkRead;
    this.progress.updateSettings({ autoMarkRead: !cur });
  }

  // ----- navigation & keyboard -----

  protected goTo(index: number): void {
    const qs = this.visibleQuestions();
    const clamped = Math.max(0, Math.min(qs.length - 1, index));
    this.currentIndex.set(clamped);
    if (clamped >= this.renderLimit()) {
      // Jumping past the cards rendered so far: render all, then focus.
      this.renderLimit.set(qs.length);
      afterNextRender(() => this.cards()[clamped]?.focusCard(), { injector: this.injector });
      return;
    }
    this.cards()[clamped]?.focusCard();
  }

  protected onKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    const tag = target.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'SELECT' ||
      tag === 'TEXTAREA' ||
      target.isContentEditable ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      // Allow ? even from nowhere special, but not from text inputs.
      return;
    }
    const card = this.cards()[this.currentIndex()];
    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        this.goTo(this.currentIndex() + 1);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        this.goTo(this.currentIndex() - 1);
        break;
      case '1': case '2': case '3': case '4': case '5':
      case '6': case '7': case '8': case '9':
        card?.selectOption(Number(event.key) - 1);
        break;
      case 'a': case 'b': case 'c': case 'd': case 'e': case 'f':
      case 'A': case 'B': case 'C': case 'D': case 'E': case 'F':
        card?.selectOption(event.key.toLowerCase().charCodeAt(0) - 97);
        break;
      case 'Enter':
        if (tag !== 'BUTTON' && tag !== 'A' && !target.closest('.dd-row')) {
          event.preventDefault();
          card?.submitFromKeyboard();
        }
        break;
      case 'h':
      case 'H':
        card?.toggleAnswer();
        break;
      case 'x':
      case 'X':
        card?.toggleExample();
        break;
      case 's':
      case 'S':
        card?.setConfidence('sure');
        break;
      case 'g':
      case 'G':
        card?.setConfidence('guess');
        break;
      case 't':
      case 'T':
        event.preventDefault();
        card?.openNote();
        break;
      case 'm':
      case 'M':
        if (card) this.progress.toggleBookmark(
          this.visibleQuestions()[this.currentIndex()].id,
          this.visibleQuestions()[this.currentIndex()].subtopic,
        );
        break;
      case 'n':
      case 'N': {
        const next = this.nextRef();
        if (next) void this.router.navigate(['/study', next.subtopic.id]);
        break;
      }
      case 'p':
      case 'P': {
        const prev = this.prevRef();
        if (prev) void this.router.navigate(['/study', prev.subtopic.id]);
        break;
      }
      case 'Escape':
        this.drawerOpen.set(false);
        break;
    }
  }

  protected onCardAnswered(index: number): void {
    this.currentIndex.set(index);
  }
}
