import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Lesson, LocalizedText } from '../../core/models/content.models';
import { ContentService } from '../../core/services/content.service';
import { LocaleService } from '../../core/services/locale.service';
import { lessonUnits, plainText } from '../../core/utils/cheatsheet';
import { renderRichText } from '../../core/utils/highlight';
import { parseDateInput } from '../../core/utils/study-plan';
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

/**
 * Cheat sheet built entirely from the lessons: every subtopic's exam tips, the
 * fact-bearing lines of every lesson section (verbatim) and every code sample.
 * Nothing is re-written here, so it stays as verified as the lessons themselves.
 */
@Component({
  selector: 'app-cheatsheet-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [RouterLink, CodeBlock, Loader],
  template: `
    <header class="cs-head">
      <h1>{{ locale.t('cs.title') }}</h1>
      <p class="cs-dim">{{ locale.t('cs.intro') }}</p>
      @if (!loading()) {
        <p class="cs-count">
          {{ locale.t('cs.counts')
              .replace('{s}', '' + totals().subs)
              .replace('{t}', '' + totals().tips)
              .replace('{f}', '' + totals().lines)
              .replace('{k}', '' + totals().key)
              .replace('{c}', '' + totals().snippets) }}
        </p>
      }
    </header>

    <div class="cs-controls">
      <input
        type="search"
        class="cs-search"
        [placeholder]="locale.t('cs.search')"
        [attr.aria-label]="locale.t('cs.search')"
        [value]="query()"
        (input)="query.set($any($event.target).value)"
      />
      <div class="cs-seg" role="group" [attr.aria-label]="locale.t('cs.detail')">
        <button type="button" [class.on]="detail() === 'full'" [attr.aria-pressed]="detail() === 'full'" (click)="detail.set('full')">
          {{ locale.t('cs.full') }}
        </button>
        <button type="button" [class.on]="detail() === 'key'" [attr.aria-pressed]="detail() === 'key'" (click)="detail.set('key')">
          {{ locale.t('cs.keyOnly') }}
        </button>
        <button type="button" [class.on]="detail() === 'tips'" [attr.aria-pressed]="detail() === 'tips'" (click)="detail.set('tips')">
          {{ locale.t('cs.tipsOnly') }}
        </button>
      </div>
      <label class="cs-check">
        <input type="checkbox" [checked]="showSyntax()" (change)="showSyntax.set(!showSyntax())" />
        {{ locale.t('cs.syntax') }}
      </label>
      <select [value]="domainFilter()" (change)="domainFilter.set($any($event.target).value)" [attr.aria-label]="locale.t('cs.domain')">
        <option value="all">{{ locale.t('cs.allDomains') }}</option>
        @for (d of sheet(); track d.id) {
          <option [value]="d.id">{{ d.title }}</option>
        }
      </select>
      <button type="button" class="btn btn-sm" (click)="print()">🖨 {{ locale.t('cs.print') }}</button>
    </div>

    @if (loading()) {
      <app-loader [label]="locale.t('common.loading')" [detail]="locale.t('loading.cached')" />
    } @else if (error()) {
      <p class="card cs-err" role="alert">{{ error() }}</p>
    } @else {
      @for (d of visible(); track d.id) {
        <section class="cs-domain">
          <h2>
            {{ d.title }}
            @if (d.weight) {
              <span class="cs-weight">{{ d.weight }}</span>
            }
          </h2>
          @for (t of d.topics; track t.id) {
            <h3 class="cs-topic">{{ t.title }}</h3>
            @for (s of t.subs; track s.id) {
              <article class="cs-sub">
                <header class="cs-sub-head">
                  <a [routerLink]="['/study', s.id]">{{ s.title }}</a>
                  @if (s.preview) {
                    <span class="chip chip-preview">{{ locale.t('study.previewBadge') }}</span>
                  }
                  @if (s.verified) {
                    <span class="cs-dim cs-small">{{ s.verified }}</span>
                  }
                </header>
                @if (s.preview && s.previewNote) {
                  <p class="cs-note"><strong>{{ locale.t('study.previewTitle') }}</strong> {{ s.previewNote }}</p>
                }
                @if (s.tips.length) {
                  <h4>{{ locale.t('cs.tips') }}</h4>
                  <ul class="cs-list">
                    @for (l of s.tips; track $index) {
                      <li class="cs-tip" [innerHTML]="l.html"></li>
                    }
                  </ul>
                }
                @for (g of s.facts; track $index) {
                  <h4>{{ g.heading }}</h4>
                  <ul class="cs-list">
                    @for (l of g.lines; track $index) {
                      <li class="cs-fact" [class.cs-key]="l.key" [innerHTML]="l.html"></li>
                    }
                  </ul>
                }
                @if (showSyntax() && s.snippets.length) {
                  @for (c of s.snippets; track $index) {
                    <div class="cs-snippet">
                      <span class="cs-dim cs-small">{{ locale.t('cs.syntaxFor') }} {{ c.heading }}</span>
                      <app-code-block [code]="c.code" [lang]="c.lang" />
                    </div>
                  }
                }
              </article>
            }
          }
        </section>
      } @empty {
        <p class="card">{{ locale.t('cs.noMatch') }}</p>
      }
    }
  `,
  styles: `
    app-cheatsheet-page { display: block; }
    .cs-dim { color: var(--text-dim); }
    .cs-small { font-size: 0.8rem; }
    .cs-count { font-weight: 600; margin: 4px 0 0; }
    .cs-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 0; margin-bottom: 8px; }
    .cs-search { flex: 1 1 220px; min-width: 0; min-height: 36px; padding: 0 10px; font: inherit;
      color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: 8px; }
    .cs-controls select { min-height: 36px; max-width: 100%; }
    .cs-seg { display: inline-flex; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
    .cs-seg button { border: 0; background: transparent; color: var(--text-dim); padding: 0 12px; min-height: 36px; font: inherit; cursor: pointer; }
    .cs-seg button + button { border-left: 1px solid var(--border); }
    .cs-seg button.on { background: var(--primary-soft); color: var(--text); font-weight: 600; }
    .cs-check { display: inline-flex; gap: 6px; align-items: center; }
    .cs-domain h2 { border-bottom: 2px solid var(--primary); padding-bottom: 4px; margin-top: 24px; }
    .cs-weight { font-size: 0.85rem; font-weight: 600; color: var(--primary); margin-left: 6px; }
    .cs-topic { margin: 16px 0 8px; color: var(--text-dim); font-size: 1rem; }
    .cs-sub { background: var(--bg-elev); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; }
    .cs-sub-head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-weight: 700; }
    .cs-sub h4 { margin: 10px 0 4px; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.4px; color: var(--text-dim); }
    .cs-list { margin: 0; padding-left: 1.1rem; }
    .cs-list li { margin: 2px 0; overflow-wrap: anywhere; font-size: 0.93rem; }
    .cs-list li p { margin: 0; }
    .cs-tip { font-weight: 500; }
    .cs-note { margin: 8px 0 0; padding: 6px 10px; border-left: 4px solid var(--warn); background: var(--warn-soft); font-size: 0.88rem; }
    .cs-snippet { margin-top: 8px; }
    .cs-err { color: var(--err); }
    @media print {
      .cs-controls { display: none; }
      .cs-sub { border: 0; padding: 0; margin-bottom: 10px; }
      .cs-sub-head, .cs-sub h4 { break-after: avoid; }
      .cs-list li, .cs-snippet { break-inside: avoid; }
      .cs-domain { break-before: page; }
      .cs-domain:first-of-type { break-before: auto; }
    }
  `,
})
export class CheatsheetPage {
  protected readonly locale = inject(LocaleService);
  private readonly content = inject(ContentService);
  private readonly sanitizer = inject(DomSanitizer);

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

  protected readonly query = signal('');
  protected readonly detail = signal<Detail>('full');
  protected readonly showSyntax = signal(false);
  protected readonly domainFilter = signal('all');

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
    const q = plainText(this.query()).trim().toLowerCase();
    const dom = this.domainFilter();
    const detail = this.detail();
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
          const snippets = s.snippets.filter((c) => c.code.toLowerCase().includes(q));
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
  }

  private line(text: string, key = true): Line {
    // renderRichText escapes its input and only emits known-safe tags.
    return { text: plainText(text), key, html: this.sanitizer.bypassSecurityTrustHtml(renderRichText(text)) };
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
