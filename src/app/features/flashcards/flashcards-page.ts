import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Lesson, LessonSection } from '../../core/models/content.models';
import { ContentService } from '../../core/services/content.service';
import { LocaleService } from '../../core/services/locale.service';
import { ProgressService } from '../../core/services/progress.service';
import {
  Flashcard,
  buildDeck,
  cardsForLesson,
  deckCounts,
  detailSections,
} from '../../core/utils/flashcards';
import { createRng, shuffled } from '../../core/utils/rng';
import { dayNumber } from '../../core/utils/srs';
import { CodeBlock } from '../../shared/code-block';
import { RichText } from '../../shared/rich-text';
import { Loader } from '../../shared/loader';

type SizeChoice = '10' | '20' | '50' | 'all';
/** 'recall': the answer is hidden until flipped. 'show': cards open on the answer side. */
type RevealMode = 'recall' | 'show';

const SIZES: readonly SizeChoice[] = ['10', '20', '50', 'all'];
const PREFS_KEY = 'dp800.flashcards.prefs.v1';

interface Prefs {
  reveal: RevealMode;
  size: SizeChoice;
  cram: boolean;
  /** Keep the "more detail" panel open from card to card. */
  detail: boolean;
}

/** Lesson sections that explain the current card, with their anchors on the Study page. */
interface CardDetail {
  subtopic: string;
  sections: { section: LessonSection; anchor: string }[];
}

function loadPrefs(): Prefs {
  const fallback: Prefs = { reveal: 'recall', size: '20', cram: false, detail: false };
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return fallback;
    const p = raw as Partial<Record<keyof Prefs, unknown>>;
    return {
      reveal: p.reveal === 'show' ? 'show' : 'recall',
      size: SIZES.includes(p.size as SizeChoice) ? (p.size as SizeChoice) : fallback.size,
      cram: p.cram === true,
      detail: p.detail === true,
    };
  } catch {
    return fallback;
  }
}

/** Horizontal drag (px) that counts as a swipe answer. */
const SWIPE_PX = 90;

/** Flashcards built from lesson exam tips, scheduled with the same Leitner boxes as questions. */
@Component({
  selector: 'app-flashcards-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RichText, CodeBlock, Loader],
  host: {
    '(document:keydown)': 'onKey($event)',
  },
  templateUrl: './flashcards-page.html',
  styleUrl: './flashcards-page.css',
})
export class FlashcardsPage {
  protected readonly locale = inject(LocaleService);
  protected readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly router = inject(Router);

  /** Route param: limit the deck to one subtopic. */
  readonly subtopicId = input<string>();

  private readonly prefs = loadPrefs();

  protected readonly phase = signal<'setup' | 'running' | 'done'>('setup');
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  /** Every card in the current scope. */
  private readonly scopeCards = signal<Flashcard[]>([]);
  protected readonly sizeOptions = SIZES;
  protected readonly size = signal<SizeChoice>(this.prefs.size);
  protected readonly cram = signal(this.prefs.cram);
  protected readonly reveal = signal<RevealMode>(this.prefs.reveal);
  /** A re-run of missed cards: answers don't touch the review schedule. */
  protected readonly practice = signal(false);
  /** Cards answered "didn't know" in the current/last session. */
  protected readonly missed = signal<Flashcard[]>([]);
  protected readonly helpOpen = signal(false);
  protected readonly detailOpen = signal(this.prefs.detail);
  /** Lessons of the current scope, for the "more detail" panel. */
  private readonly lessons = signal<ReadonlyMap<string, Lesson>>(new Map());
  private readonly help = viewChild<ElementRef<HTMLDialogElement>>('help');

  protected readonly deck = signal<Flashcard[]>([]);
  protected readonly index = signal(0);
  protected readonly flipped = signal(false);
  /** One entry per answered card: true = knew it. */
  protected readonly results = signal<boolean[]>([]);

  // swipe state
  protected readonly dragX = signal(0);
  protected readonly dragging = signal(false);
  private startX = 0;
  private pointerId: number | null = null;

  protected readonly counts = computed(() =>
    deckCounts(this.scopeCards(), this.progress.cards(), dayNumber(Date.now())),
  );

  private readonly limit = computed(() =>
    this.size() === 'all' ? Number.MAX_SAFE_INTEGER : Number(this.size()),
  );

  protected readonly deckSize = computed(
    () =>
      buildDeck(
        this.scopeCards(),
        this.progress.cards(),
        dayNumber(Date.now()),
        this.limit(),
        this.cram(),
      ).length,
  );

  protected readonly current = computed(() => this.deck()[this.index()] ?? null);

  /** The lesson section(s) behind the current card's tip — verified lesson text, nothing new. */
  protected readonly detail = computed<CardDetail | null>(() => {
    const card = this.current();
    const lesson = card ? this.lessons().get(card.subtopic) : undefined;
    if (!card || !lesson) return null;
    const recap = lesson.prerequisiteRecap ?? [];
    const all = [...recap, ...lesson.sections];
    return {
      subtopic: card.subtopic,
      sections: detailSections(all, card.back.en).map((k) => ({
        section: all[k],
        anchor: k < recap.length ? `sec-r${k}` : `sec-${k - recap.length}`,
      })),
    };
  });
  protected readonly knewCount = computed(() => this.results().filter((r) => r).length);

  protected readonly dragTransform = computed(() => {
    const x = this.dragX();
    return x === 0 ? null : `translateX(${x}px) rotate(${x / 30}deg)`;
  });
  protected readonly swipeHint = computed<'yes' | 'no' | null>(() => {
    const x = this.dragX();
    if (!this.flipped() || Math.abs(x) < SWIPE_PX / 2) return null;
    return x > 0 ? 'yes' : 'no';
  });

  constructor() {
    effect(() => {
      const prefs: Prefs = {
        reveal: this.reveal(),
        size: this.size(),
        cram: this.cram(),
        detail: this.detailOpen(),
      };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
      } catch {
        // storage unavailable — the choices still apply to this visit
      }
    });
    // (Re)load the cards whenever the scope or the manifest changes.
    effect(() => {
      const id = this.subtopicId();
      const refs = this.content.subtopicRefs();
      if (refs.length === 0) return;
      const scope = id ? refs.filter((r) => r.subtopic.id === id) : refs;
      this.loading.set(true);
      this.loadError.set(null);
      this.phase.set('setup');
      void Promise.all([
        this.content.getFlashcardPrompts(),
        Promise.all(scope.map((r) => this.content.getLesson(r.subtopic))),
      ])
        .then(([prompts, lessons]) => {
          if (this.subtopicId() !== id) return;
          this.scopeCards.set(
            lessons.flatMap((l) => cardsForLesson(l.subtopic, l.examTips, prompts.prompts[l.subtopic])),
          );
          this.lessons.set(new Map(lessons.map((l) => [l.subtopic, l])));
          this.loading.set(false);
        })
        .catch((e: unknown) => {
          this.loadError.set(e instanceof Error ? e.message : String(e));
          this.loading.set(false);
        });
    });
  }

  protected onScope(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    void this.router.navigate(value ? ['/flashcards', value] : ['/flashcards']);
  }

  protected onSize(event: Event): void {
    this.size.set((event.target as HTMLSelectElement).value as SizeChoice);
  }

  protected setCram(value: boolean): void {
    this.cram.set(value);
  }

  protected setReveal(mode: RevealMode): void {
    this.reveal.set(mode);
  }

  protected start(): void {
    const deck = buildDeck(
      this.scopeCards(),
      this.progress.cards(),
      dayNumber(Date.now()),
      this.limit(),
      this.cram(),
    );
    if (deck.length === 0) return;
    // Mix subtopics within the session; due cards were already picked first.
    this.run(deck, false);
  }

  /** Go through the cards missed last session once more, as practice. */
  protected startMissed(): void {
    const deck = this.missed();
    if (deck.length > 0) this.run(deck, true);
  }

  private run(cards: Flashcard[], practice: boolean): void {
    this.deck.set(shuffled(cards, createRng(Date.now() % 2 ** 31)));
    this.practice.set(practice);
    this.missed.set([]);
    this.index.set(0);
    this.results.set([]);
    this.flipped.set(this.reveal() === 'show');
    this.phase.set('running');
  }

  protected flip(): void {
    this.flipped.update((f) => !f);
  }

  /** Switch answer mode mid-session; the current card follows it. */
  protected toggleReveal(): void {
    const next: RevealMode = this.reveal() === 'show' ? 'recall' : 'show';
    this.reveal.set(next);
    this.flipped.set(next === 'show');
  }

  protected answer(knew: boolean): void {
    const card = this.current();
    if (!card || !this.flipped()) return;
    if (!this.practice()) this.progress.recordCard(card.id, card.subtopic, knew);
    this.results.update((r) => [...r, knew]);
    if (!knew) this.missed.update((m) => [...m, card]);
    this.next();
  }

  /** Grade from the keyboard: a hidden answer is revealed first, never graded unseen. */
  private grade(knew: boolean): void {
    if (!this.flipped()) this.flipped.set(true);
    else this.answer(knew);
  }

  /** Open/close the lesson detail; on a hidden card this reveals the answer with it. */
  protected toggleDetail(): void {
    if (!this.flipped()) {
      this.flipped.set(true);
      this.detailOpen.set(true);
    } else {
      this.detailOpen.update((v) => !v);
    }
  }

  protected skip(): void {
    if (this.current()) this.next();
  }

  protected end(): void {
    this.resetDrag();
    this.phase.set('done');
  }

  private next(): void {
    this.dragX.set(0);
    if (this.index() + 1 < this.deck().length) {
      this.index.update((i) => i + 1);
      this.flipped.set(this.reveal() === 'show');
    } else {
      this.phase.set('done');
    }
  }

  protected openHelp(): void {
    const dialog = this.help()?.nativeElement;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    this.helpOpen.set(true);
  }

  protected subtopicTitle(id: string): string {
    const ref = this.content.refById().get(id);
    return ref ? this.locale.lt(ref.subtopic.title) : id;
  }

  // ----- swipe ---------------------------------------------------------------

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    // Buttons, links and the detail panel inside the card work normally (no flip/swipe).
    if ((event.target as HTMLElement).closest('a, button, .detail')) return;
    this.pointerId = event.pointerId;
    this.startX = event.clientX;
    this.dragging.set(true);
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    // Only answered (flipped) cards can be swiped away; the front just wiggles a little.
    const dx = event.clientX - this.startX;
    this.dragX.set(this.flipped() ? dx : dx / 6);
  }

  protected onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    const dx = event.clientX - this.startX;
    this.resetDrag();
    if (this.flipped() && Math.abs(dx) >= SWIPE_PX) this.answer(dx > 0);
    else if (Math.abs(dx) < 8) this.flip();
  }

  protected resetDrag(): void {
    this.pointerId = null;
    this.dragging.set(false);
    this.dragX.set(0);
  }

  // ----- keyboard ------------------------------------------------------------

  protected onKey(event: KeyboardEvent): void {
    if (this.helpOpen()) return; // the dialog handles its own keys (Esc closes it)
    const target = event.target as HTMLElement;
    const tag = target.tagName;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const isRadio = tag === 'INPUT' && (target as HTMLInputElement).type === 'radio';
    if ((tag === 'INPUT' && !isRadio) || tag === 'SELECT' || tag === 'TEXTAREA' || target.isContentEditable) {
      return;
    }
    if (event.key === '?') {
      event.preventDefault();
      this.openHelp();
      return;
    }
    // Space/Enter on a focused button or link keep their native meaning.
    const onControl = tag === 'BUTTON' || tag === 'A';
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

    switch (this.phase()) {
      case 'setup':
        if (key === 'Enter' && !onControl) {
          event.preventDefault();
          this.start();
        }
        return;
      case 'done':
        if (onControl || isRadio) return;
        if (key === 'Enter' || key === 'r') {
          event.preventDefault();
          this.phase.set('setup');
        } else if (key === 'm' && this.missed().length > 0) {
          event.preventDefault();
          this.startMissed();
        }
        return;
      case 'running':
        switch (key) {
          case ' ':
          case 'Enter':
            if (onControl) return;
            event.preventDefault();
            this.flip();
            break;
          case 'ArrowRight':
          case '1':
            event.preventDefault();
            this.grade(true);
            break;
          case 'ArrowLeft':
          case '2':
            event.preventDefault();
            this.grade(false);
            break;
          case 's':
            event.preventDefault();
            this.skip();
            break;
          case 'a':
            event.preventDefault();
            this.toggleReveal();
            break;
          case 'd':
            event.preventDefault();
            this.toggleDetail();
            break;
          case 'Escape':
            event.preventDefault();
            this.end();
            break;
        }
    }
  }
}
