/**
 * Cheat-sheet extraction: splits a lesson section body into units (bullet /
 * numbered lines and paragraph sentences) WITHOUT rewriting them, so the cheat
 * sheet only ever shows text that is already in the (verified) lessons.
 *
 * A unit is a "key fact" when it contains a **bold** term, a `code` term or a
 * number; the condensed view shows only those, the full view shows every unit.
 */

const FACT_MARKER = /\*\*[^*]+\*\*|`[^`]+`|\d/;

/** Characters that may start a new sentence after ". " */
const SENTENCE_START = /[A-Z0-9(`*"'“‘[]/;

function balanced(s: string): boolean {
  const ticks = (s.match(/`/g) ?? []).length;
  const bold = (s.match(/\*\*/g) ?? []).length;
  return ticks % 2 === 0 && bold % 2 === 0;
}

/**
 * Split a paragraph into sentences at ". ", "! " or "? " followed by a likely
 * sentence start — never inside `code` or **bold** spans.
 */
export function splitSentences(paragraph: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < paragraph.length - 1; i++) {
    const ch = paragraph[i];
    if ((ch !== '.' && ch !== '!' && ch !== '?') || paragraph[i + 1] !== ' ') continue;
    let j = i + 1;
    while (paragraph[j] === ' ') j++;
    if (j >= paragraph.length || !SENTENCE_START.test(paragraph[j])) continue;
    const candidate = paragraph.slice(start, i + 1);
    // Skip common abbreviations and anything that would cut a code/bold span.
    if (/\b(e\.g|i\.e|vs|etc|approx|incl)\.$/i.test(candidate) || !balanced(candidate)) continue;
    out.push(candidate.trim());
    start = j;
  }
  const rest = paragraph.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

export interface LessonUnit {
  text: string;
  /** Contains a bold term, code or a number. */
  key: boolean;
}

/** Every unit of one section body, in its original order and wording. */
export function lessonUnits(body: string): LessonUnit[] {
  const units: LessonUnit[] = [];
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const item = /^(?:[-*]|\d+\.)\s+(.*)$/.exec(line);
    const parts = item ? [item[1]] : splitSentences(line);
    for (const text of parts) units.push({ text, key: FACT_MARKER.test(text) });
  }
  return units;
}

/** Only the key-fact units of one section body. */
export function keyFacts(body: string): string[] {
  return lessonUnits(body)
    .filter((u) => u.key)
    .map((u) => u.text);
}

/** Text without **, * and ` markup, for searching. */
export function plainText(text: string): string {
  return text.replace(/\*\*|`/g, '').replace(/\*([^*\s][^*]*)\*/g, '$1');
}

/** Every **bold** and `code` term in a text (for completeness checks). */
export function markedTerms(text: string): string[] {
  return [...text.matchAll(/\*\*([^*]+)\*\*|`([^`]+)`/g)].map((m) => (m[1] ?? m[2]).trim());
}

/**
 * A number, optionally a range ("1–230") and a unit ("100 MB", "30 seconds").
 * Not preceded by a letter/digit/dot/#/slash/hyphen, so identifiers (`d3`,
 * `v1`), entities (`&#39;`) and paths are left alone.
 */
const NUMBER_TOKEN =
  /(?<![\p{L}\d.#&/_-])\d+(?:[.,]\d+)*(?:\s?[–-]\s?\d+(?:[.,]\d+)*)?(?:\s?(?:%|ms|KB|MB|GB|TB|seconds?|minutes?|hours?|days?|characters?|tokens?|dimensions?))?(?![\p{L}\d])/gu;

/**
 * Wrap numbers and limits in rendered rich-text HTML with
 * `<span class="cs-num">`, so they stand out as badges. Only plain text is
 * touched — never tags, `<code>` or link text — and years (2025) are skipped.
 */
export function markNumbers(html: string): string {
  let skipDepth = 0;
  return html
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        const m = /^<(\/?)(code|a|pre)\b/i.exec(part);
        if (m) skipDepth += m[1] ? -1 : 1;
        return part;
      }
      if (skipDepth > 0 || !part) return part;
      return part.replace(NUMBER_TOKEN, (tok) =>
        /^(19|20)\d\d$/.test(tok) ? tok : `<span class="cs-num">${tok}</span>`,
      );
    })
    .join('');
}
