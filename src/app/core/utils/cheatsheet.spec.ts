import { keyFacts, lessonUnits, markedTerms, plainText, splitSentences } from './cheatsheet';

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

  it('lists every unit and flags key facts', () => {
    expect(lessonUnits('Narrative only. Has `code`.\n- plain bullet')).toEqual([
      { text: 'Narrative only.', key: false },
      { text: 'Has `code`.', key: true },
      { text: 'plain bullet', key: false },
    ]);
  });

  it('strips markup for search', () => {
    expect(plainText('A **recursive** member uses `OPTION (MAXRECURSION n)` and *one* rule')).toBe(
      'A recursive member uses OPTION (MAXRECURSION n) and one rule',
    );
  });

  it('loses no bold or code term', () => {
    const body = 'Plain intro. Then **x** and `y`.\n- bullet with `z`';
    const kept = keyFacts(body).join('\n');
    for (const t of markedTerms(body)) expect(kept).toContain(t);
  });
});
