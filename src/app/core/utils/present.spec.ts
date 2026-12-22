import { Option, Question } from '../models/content.models';
import { explanationOf, presentQuestion, resolveOptionRefs, stripOptionRefs } from './present';

const opt = (id: string): Option => ({ id, text: { en: id.toUpperCase() } });
const base = {
  domain: 'd',
  topic: 't',
  subtopic: 's',
  difficulty: 'easy',
  text: { en: '?' },
  sources: [],
} as const;

const single = (id: string): Question => ({
  ...base,
  sources: [],
  id,
  type: 'single',
  options: ['a', 'b', 'c', 'd'].map(opt),
  answer: ['a'],
  explanation: { en: 'A fails ([[b]]); so do [[c,d]].' },
});
const ids = (list: readonly { id: string }[] | undefined) => (list ?? []).map((o) => o.id).join('');

describe('presentQuestion', () => {
  it('gives the same order for the same seed and leaves the original alone', () => {
    const q = single('q1');
    expect(ids(presentQuestion(q, 'mock-1').options)).toBe(ids(presentQuestion(q, 'mock-1').options));
    presentQuestion(q, 'mock-2');
    expect(ids(q.options)).toBe('abcd');
  });

  it('spreads the right answer over every position', () => {
    const at = [0, 0, 0, 0];
    for (let i = 0; i < 2000; i++) {
      at[presentQuestion(single(`q${i}`), 'mock-1').options!.findIndex((o) => o.id === 'a')]++;
    }
    for (const n of at) expect(n).toBeGreaterThan(400);
  });

  it('never shows an ordering question already solved', () => {
    for (let i = 0; i < 300; i++) {
      const q: Question = {
        ...single(`o${i}`),
        type: 'dragdrop-order',
        options: undefined,
        items: ['i1', 'i2', 'i3'].map(opt),
        answer: ['i1', 'i2', 'i3'],
      };
      const shown = presentQuestion(q, 'x').items!;
      expect(ids(shown)).not.toBe('i1i2i3');
      expect(shown.length).toBe(3);
    }
  });

  it('shuffles dropdown choices and match targets but keeps yes/no statements in order', () => {
    const choices = ['c1', 'c2', 'c3', 'c4', 'c5'].map(opt);
    let moved = 0;
    for (let i = 0; i < 20; i++) {
      const q = presentQuestion(
        {
          ...single(`m${i}`),
          options: undefined,
          blanks: [{ id: 'b1', choices }],
          targets: choices,
          statements: choices,
        },
        'x',
      );
      if (ids(q.blanks![0].choices) !== ids(choices) && ids(q.targets) !== ids(choices)) moved++;
      expect(ids(q.statements)).toBe(ids(choices));
    }
    expect(moved).toBeGreaterThan(15);
  });
});

describe('option references in explanations', () => {
  const options = ['c', 'a', 'd', 'b'].map(opt);

  it('uses the letters on screen, in alphabetical order', () => {
    expect(resolveOptionRefs('No ([[b]]), and [[d,c]] fail.', options)).toBe('No (D), and A, C fail.');
  });

  it('points at the right option after shuffling', () => {
    const shown = presentQuestion(single('q9'), 'seed');
    const letter = 'ABCD'[shown.options!.findIndex((o) => o.id === 'b')];
    expect(explanationOf(shown).en).toContain(`A fails (${letter});`);
  });

  it('leaves explanations of questions without options untouched', () => {
    const q = { ...single('q'), options: undefined };
    expect(explanationOf(q)).toBe(q.explanation);
  });

  it('can be stripped for places that show no options', () => {
    expect(stripOptionRefs('No ([[b]]), and [[d,c]] fail.')).toBe('No, and … fail.');
  });
});
