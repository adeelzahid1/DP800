import { LocalizedText, Option, Question } from '../models/content.models';
import { createRng, hashSeed, shuffled } from './rng';

/**
 * The question as the learner sees it: options, dropdown choices, match items
 * and targets, and ordering items in a random order. The content files list
 * the right answer first, so a question must never be shown without this.
 *
 * The same seed always gives the same order, so a mock exam looks the same
 * after a refresh and on its results page. Yes/no statements keep their order
 * because some refer to the one before ("It also…").
 */
export function presentQuestion(q: Question, seed: string): Question {
  const rng = createRng(hashSeed(`${seed}|${q.id}`));
  const out: Question = { ...q };
  if (q.options) out.options = shuffled(q.options, rng);
  if (q.blanks) out.blanks = q.blanks.map((b) => ({ ...b, choices: shuffled(b.choices, rng) }));
  if (q.targets) out.targets = shuffled(q.targets, rng);
  if (q.items) {
    out.items = shuffled(q.items, rng);
    if (q.type === 'dragdrop-order' && q.items.length > 1) {
      // An ordering question must not start out solved.
      while (isInOrder(out.items, q.answer)) out.items = shuffled(q.items, rng);
    }
  }
  return out;
}

function isInOrder(items: readonly Option[], answer: readonly string[] = []): boolean {
  return items.every((it, i) => it.id === answer[i]);
}

/** Letter shown next to the option at `index` (0 = A). */
export function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/** `[[b]]` or `[[b,d]]` in an explanation: options named by their id. */
const OPTION_REF = /\[\[([a-z](?:,[a-z])*)\]\]/g;

/** Replace option references with the letters those options have on screen. */
export function resolveOptionRefs(text: string, options: readonly Option[]): string {
  return text.replace(OPTION_REF, (_, ids: string) =>
    ids
      .split(',')
      .map((id) => options.findIndex((o) => o.id === id))
      .filter((i) => i >= 0)
      .sort((a, b) => a - b)
      .map(optionLetter)
      .join(', '),
  );
}

/** The explanation of a presented question, naming options by their current letters. */
export function explanationOf(q: Question): LocalizedText {
  const options = q.options;
  if (!options) return q.explanation;
  const out: LocalizedText = { en: resolveOptionRefs(q.explanation.en, options) };
  for (const [locale, text] of Object.entries(q.explanation)) {
    if (text !== undefined) out[locale] = resolveOptionRefs(text, options);
  }
  return out;
}

/** Explanation text without option references, for places that don't show the options. */
export function stripOptionRefs(text: string): string {
  return text.replace(/\s*\(\[\[[a-z,]+\]\]\)/g, '').replace(OPTION_REF, '…');
}
