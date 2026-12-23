import { Injectable, computed, signal } from '@angular/core';
import {
  CaseStudy,
  ContentManifest,
  DomainMeta,
  Lesson,
  Question,
  QuestionBank,
  SubtopicMeta,
  TopicMeta,
} from '../models/content.models';
import { Diagram, DiagramFile } from '../models/diagram.models';
import { cachedJson, networkFirstJson, prefetch } from '../utils/content-cache';
import { FlashcardPrompts } from '../utils/flashcards';

/** A question together with the case study it belongs to, if any. */
export interface LoadedQuestion {
  q: Question;
  caseStudy: CaseStudy | null;
}

export interface SubtopicRef {
  domain: DomainMeta;
  topic: TopicMeta;
  subtopic: SubtopicMeta;
  /** Index in the flattened subtopic order (for prev/next navigation). */
  index: number;
}

@Injectable({ providedIn: 'root' })
export class ContentService {
  readonly manifest = signal<ContentManifest | null>(null);
  readonly loadError = signal<string | null>(null);
  /** Foreground content loads in flight (drives the top loading bar). */
  readonly pending = signal(0);

  private readonly lessonCache = new Map<string, Promise<Lesson>>();
  private readonly bankCache = new Map<string, Promise<QuestionBank>>();
  private readonly diagramCache = new Map<string, Promise<Diagram[]>>();
  private flashcardPrompts: Promise<FlashcardPrompts> | null = null;

  /** Flattened subtopic list in tree order. */
  readonly subtopicRefs = computed<SubtopicRef[]>(() => {
    const m = this.manifest();
    if (!m) return [];
    const refs: SubtopicRef[] = [];
    for (const domain of m.domains) {
      for (const topic of domain.topics) {
        for (const subtopic of topic.subtopics) {
          refs.push({ domain, topic, subtopic, index: refs.length });
        }
      }
    }
    return refs;
  });

  readonly refById = computed<Map<string, SubtopicRef>>(() => {
    const map = new Map<string, SubtopicRef>();
    for (const ref of this.subtopicRefs()) map.set(ref.subtopic.id, ref);
    return map;
  });

  constructor() {
    void this.loadManifest();
  }

  private async loadManifest(): Promise<void> {
    try {
      this.manifest.set(await this.track(networkFirstJson<ContentManifest>('content/manifest.json')));
      this.schedulePrefetch();
    } catch (e) {
      this.loadError.set(`Could not load content manifest: ${String(e)}`);
    }
  }

  private track<T>(p: Promise<T>): Promise<T> {
    this.pending.update((n) => n + 1);
    return p.finally(() => this.pending.update((n) => n - 1));
  }

  /**
   * Once the app is idle, download every lesson and question bank that isn't
   * cached yet, so later tab switches don't wait for the network.
   */
  private schedulePrefetch(): void {
    const m = this.manifest();
    if (!m) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    const urls = ['content/flashcards.json'];
    for (const d of m.domains)
      for (const t of d.topics)
        for (const s of t.subtopics) {
          urls.push(`content/${s.lessonFile}`);
          if (s.questionFile) urls.push(`content/${s.questionFile}`);
          if (s.diagramFile) urls.push(`content/${s.diagramFile}`);
        }
    const start = () => void prefetch(urls, 4);
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void })
      .requestIdleCallback;
    setTimeout(() => (idle ? idle(start, { timeout: 5000 }) : start()), 2000);
  }

  getLesson(sub: SubtopicMeta): Promise<Lesson> {
    let p = this.lessonCache.get(sub.id);
    if (!p) {
      p = this.track(cachedJson<Lesson>(`content/${sub.lessonFile}`));
      p.catch(() => this.lessonCache.delete(sub.id));
      this.lessonCache.set(sub.id, p);
    }
    return p;
  }

  /** The diagrams of a lesson. */
  getDiagrams(sub: SubtopicMeta): Promise<Diagram[]> {
    if (!sub.diagramFile) return Promise.resolve([]);
    let p = this.diagramCache.get(sub.id);
    if (!p) {
      p = this.track(cachedJson<DiagramFile>(`content/${sub.diagramFile}`)).then((f) => f.diagrams);
      p.catch(() => this.diagramCache.delete(sub.id));
      this.diagramCache.set(sub.id, p);
    }
    return p;
  }

  /** One diagram by "subtopic/diagram-id", or null when it can't be loaded. */
  async getDiagram(ref: string): Promise<Diagram | null> {
    const [subtopicId, id] = ref.split('/');
    const sub = this.refById().get(subtopicId)?.subtopic;
    if (!sub?.diagramFile) return null;
    const find = (list: Diagram[]) => list.find((d) => d.id === id);
    try {
      const saved = find(await this.getDiagrams(sub));
      if (saved) return saved;
      // The copy saved on this device may be from before this diagram was added.
      const fresh = await this.track(networkFirstJson<DiagramFile>(`content/${sub.diagramFile}`));
      return find(fresh.diagrams) ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Load specific questions (with their case studies) from their banks.
   * Ids no longer present in a bank are left out.
   */
  async loadQuestions(
    wanted: readonly { id: string; subtopic: string }[],
  ): Promise<LoadedQuestion[]> {
    const refs = this.refById();
    const subtopics = [...new Set(wanted.map((w) => w.subtopic))];
    const banks = await Promise.all(
      subtopics.map((s) => {
        const ref = refs.get(s);
        return ref ? this.getBank(ref.subtopic) : Promise.resolve(null);
      }),
    );
    const byId = new Map<string, LoadedQuestion>();
    for (const bank of banks) {
      if (!bank) continue;
      for (const q of bank.questions) {
        const caseStudy = q.caseId ? (bank.cases?.find((c) => c.id === q.caseId) ?? null) : null;
        byId.set(q.id, { q, caseStudy });
      }
    }
    return wanted.map((w) => byId.get(w.id)).filter((x): x is LoadedQuestion => !!x);
  }

  /** Recall prompts for every lesson's exam tips (public/content/flashcards.json). */
  getFlashcardPrompts(): Promise<FlashcardPrompts> {
    if (!this.flashcardPrompts) {
      this.flashcardPrompts = this.track(cachedJson<FlashcardPrompts>('content/flashcards.json'));
      this.flashcardPrompts.catch(() => (this.flashcardPrompts = null));
    }
    return this.flashcardPrompts;
  }

  getBank(sub: SubtopicMeta): Promise<QuestionBank> {
    if (!sub.questionFile) return Promise.resolve({ subtopic: sub.id, questions: [] });
    let p = this.bankCache.get(sub.id);
    if (!p) {
      p = this.track(cachedJson<QuestionBank>(`content/${sub.questionFile}`));
      p.catch(() => this.bankCache.delete(sub.id));
      this.bankCache.set(sub.id, p);
    }
    return p;
  }

  neighbor(subtopicId: string, dir: 1 | -1): SubtopicRef | null {
    const ref = this.refById().get(subtopicId);
    if (!ref) return null;
    return this.subtopicRefs()[ref.index + dir] ?? null;
  }
}
