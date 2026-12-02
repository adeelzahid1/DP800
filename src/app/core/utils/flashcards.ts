import { LocalizedText } from '../models/content.models';
import { CardMap } from '../models/progress.models';

/** Shape of public/content/flashcards.json. */
export interface FlashcardPrompts {
  version: number;
  /** subtopicId -> one prompt per lesson exam tip, in the same order. */
  prompts: Record<string, LocalizedText[]>;
}

/** One flashcard: a recall prompt on the front, the lesson's exam tip on the back. */
export interface Flashcard {
  id: string;
  subtopic: string;
  front: LocalizedText;
  back: LocalizedText;
}

/** 32-bit FNV-1a hash as 8 hex chars. */
export function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Card ids hash the English tip text, so reordering tips keeps progress and
 * rewriting a tip starts that card fresh.
 */
export function cardId(subtopic: string, tip: LocalizedText): string {
  return `${subtopic}:${fnv1a(tip.en)}`;
}

/** Pair a lesson's exam tips with their prompts. Tips without a prompt are skipped. */
export function cardsForLesson(
  subtopic: string,
  tips: readonly LocalizedText[],
  prompts: readonly LocalizedText[] | undefined,
): Flashcard[] {
  if (!prompts) return [];
  const out: Flashcard[] = [];
  tips.forEach((tip, i) => {
    const front = prompts[i];
    if (front) out.push({ id: cardId(subtopic, tip), subtopic, front, back: tip });
  });
  return out;
}

export interface DeckCounts {
  due: number;
  fresh: number;
  total: number;
}

export function deckCounts(cards: readonly Flashcard[], state: CardMap, today: number): DeckCounts {
  let due = 0;
  let fresh = 0;
  for (const c of cards) {
    const s = state[c.id];
    if (!s) fresh++;
    else if (s.dueDay !== undefined && s.dueDay <= today) due++;
  }
  return { due, fresh, total: cards.length };
}

/**
 * Cards for a session: due cards first (most overdue first), then new ones, up
 * to `limit`. With `all`, every card in scope is included in its natural order.
 */
export function buildDeck(
  cards: readonly Flashcard[],
  state: CardMap,
  today: number,
  limit: number,
  all = false,
): Flashcard[] {
  if (all) return cards.slice(0, limit);
  const due = cards
    .filter((c) => {
      const d = state[c.id]?.dueDay;
      return d !== undefined && d <= today;
    })
    .sort((a, b) => (state[a.id].dueDay ?? 0) - (state[b.id].dueDay ?? 0));
  const fresh = cards.filter((c) => !state[c.id]);
  return [...due, ...fresh].slice(0, limit);
}

// ----- "more detail": which lesson sections explain a tip ---------------------

/** Minimal section shape for matching (English text is used for scoring). */
export interface DetailSection {
  heading: LocalizedText;
  body: LocalizedText;
  code?: string;
}

const DETAIL_STOP = new Set(
  (
    "the and for with that this are not from into than then when what which while your you use used using " +
    "can cannot will only also each its has have was were but all any one two per via vs out more most less " +
    "such them they their there here how why does don't isn't exam question questions answer correct pick " +
    'choose prefer about over under same other new like just'
  ).split(' '),
);

function detailTokens(text: string): string[] {
  return text
    .replace(/\*\*|`/g, ' ')
    .toLowerCase()
    .split(/[^a-z0-9_@#]+/)
    .filter((t) => (t.length >= 3 || /^\d{2,}$/.test(t)) && !DETAIL_STOP.has(t));
}

function bigrams(tokens: readonly string[]): string[] {
  return tokens.slice(1).map((t, i) => `${tokens[i]} ${t}`);
}

/**
 * Indexes (into `sections`) of the lesson sections that explain `tip`, best
 * first: the best match, plus the runner-up when it scores almost as well.
 * Scoring: the tip's distinctive words (weighted by how few sections use
 * them, extra for heading words) plus shared two-word phrases. Returns [] when
 * nothing matches well enough.
 */
export function detailSections(sections: readonly DetailSection[], tip: string): number[] {
  if (sections.length === 0) return [];
  const docs = sections.map((s) => {
    const all = detailTokens(`${s.heading.en} ${s.body.en} ${s.code ?? ''}`);
    return { words: new Set(all), pairs: new Set(bigrams(all)), heading: new Set(detailTokens(s.heading.en)) };
  });
  const df = new Map<string, number>();
  for (const d of docs) for (const w of d.words) df.set(w, (df.get(w) ?? 0) + 1);
  const n = docs.length;
  const idf = (w: string) => Math.log(1 + n / (df.get(w) ?? n));

  const tipTokens = detailTokens(tip);
  const words = [...new Set(tipTokens)];
  const pairs = new Set(bigrams(tipTokens));
  const possible = words.reduce((sum, w) => sum + (df.has(w) ? idf(w) : 0), 0);
  if (possible === 0) return [];

  const scored = docs
    .map((d, index) => {
      let score = 0;
      for (const w of words) if (d.words.has(w)) score += idf(w) * (d.heading.has(w) ? 1.5 : 1);
      for (const p of pairs) if (d.pairs.has(p)) score += 0.5;
      return { index, score };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const [best, second] = scored;
  if (best.score / possible < 0.35) return [];
  return second && second.score >= best.score * 0.8 ? [best.index, second.index] : [best.index];
}
