import { keyFacts, markedTerms, splitSentences } from './cheatsheet';

describe('cheatsheet', () => {
  it('splits sentences without breaking code, bold or abbreviations', () => {
    expect(splitSentences('First one. Second, e.g. this. Third `a. B` stays. **Bold. Text** too.')).toEqual([
      'First one.',
      'Second, e.g. this.',
      'Third `a. B` stays.',
      '**Bold. Text** too.',
    ]);
  });

  it('keeps fact-bearing bullets and sentences verbatim and drops narrative', () => {
    const body =
      'A recursive CTE has an **anchor** member. It is handy for trees. Default limit is 100 levels.\n' +
      '- Use `OPTION (MAXRECURSION n)` to change it\n' +
      '- Think before you recurse\n' +
      '1. Step **one**';
    expect(keyFacts(body)).toEqual([
      'A recursive CTE has an **anchor** member.',
      'Default limit is 100 levels.',
      'Use `OPTION (MAXRECURSION n)` to change it',
      'Step **one**',
    ]);
  });

  it('loses no bold or code term', () => {
    const body = 'Plain intro. Then **x** and `y`.\n- bullet with `z`';
    const kept = keyFacts(body).join('\n');
    for (const t of markedTerms(body)) expect(kept).toContain(t);
  });
});
