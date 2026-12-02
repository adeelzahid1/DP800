/**
 * Cheat-sheet extraction: pulls the fact-bearing lines out of a lesson section
 * body WITHOUT rewriting them, so the cheat sheet only ever shows text that is
 * already in the (verified) lessons.
 *
 * A "fact" is a bullet / numbered line, or a sentence of a paragraph, that
 * contains a **bold** term, a `code` term or a number. Pure narrative sentences
 * are left to the full lesson.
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

/** Fact lines from one section body, in their original order and wording. */
export function keyFacts(body: string): string[] {
  const facts: string[] = [];
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const item = /^(?:[-*]|\d+\.)\s+(.*)$/.exec(line);
    if (item) {
      if (FACT_MARKER.test(item[1])) facts.push(item[1]);
      continue;
    }
    for (const sentence of splitSentences(line)) {
      if (FACT_MARKER.test(sentence)) facts.push(sentence);
    }
  }
  return facts;
}

/** Every **bold** and `code` term in a text (for completeness checks). */
export function markedTerms(text: string): string[] {
  return [...text.matchAll(/\*\*([^*]+)\*\*|`([^`]+)`/g)].map((m) => (m[1] ?? m[2]).trim());
}
