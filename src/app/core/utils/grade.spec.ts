import { Question } from '../models/content.models';
import { gradePoints, hasResponse } from './grade';

const q = (patch: Partial<Question>): Question => ({
  id: 'q',
  domain: 'd',
  topic: 't',
  subtopic: 's',
  type: 'single',
  difficulty: 'easy',
  text: { en: '' },
  explanation: { en: '' },
  sources: [],
  ...patch,
});

describe('gradePoints', () => {
  it('gives one point per correct part, also when the answer is incomplete', () => {
    const match = q({ type: 'dragdrop-match', answerMap: { i1: 't1', i2: 't2', i3: 't3', i4: 't4' } });
    expect(gradePoints(match, { answerMap: { i1: 't1', i2: 't2', i3: 't4' } })).toEqual({ earned: 2, possible: 4 });
    const yesno = q({ type: 'yesno', answerMap: { s1: 'yes', s2: 'no', s3: 'no' } });
    expect(gradePoints(yesno, { answerMap: { s1: 'yes', s2: 'no', s3: 'yes' } })).toEqual({ earned: 2, possible: 3 });
    expect(gradePoints(yesno, undefined)).toEqual({ earned: 0, possible: 3 });
  });

  it('gives nothing for selecting every option', () => {
    const multi = q({ type: 'multiple', answer: ['a', 'c'] });
    expect(gradePoints(multi, { answer: ['a', 'b'] })).toEqual({ earned: 1, possible: 2 });
    expect(gradePoints(multi, { answer: ['a', 'c'] })).toEqual({ earned: 2, possible: 2 });
    expect(gradePoints(multi, { answer: ['a', 'b', 'c', 'd', 'e'] })).toEqual({ earned: 0, possible: 2 });
  });

  it('counts single choice and ordering as one point for the whole answer', () => {
    expect(gradePoints(q({ answer: ['a'] }), { answer: ['a'] })).toEqual({ earned: 1, possible: 1 });
    const order = q({
      type: 'dragdrop-order',
      items: [],
      answer: ['i1', 'i2', 'i3'],
    });
    expect(gradePoints(order, { answer: ['i1', 'i3', 'i2'] })).toEqual({ earned: 0, possible: 1 });
  });

  it('tells an incomplete response from no response', () => {
    expect(hasResponse({ answerMap: { i1: 't1' } })).toBeTrue();
    expect(hasResponse({ answer: [], answerMap: {} })).toBeFalse();
    expect(hasResponse(undefined)).toBeFalse();
  });
});
