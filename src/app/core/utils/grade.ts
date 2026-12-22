import { Question } from '../models/content.models';

export interface Response {
  answer?: string[];
  answerMap?: Record<string, string>;
}

/** True when the response is complete enough to count as "answered". */
export function isAnswered(q: Question, r: Response | undefined): boolean {
  if (!r) return false;
  switch (q.type) {
    case 'single':
    case 'multiple':
      return (r.answer?.length ?? 0) > 0;
    case 'dragdrop-order':
      return (r.answer?.length ?? 0) === (q.items?.length ?? 0);
    case 'dragdrop-match':
      return Object.keys(r.answerMap ?? {}).length === (q.items?.length ?? 0);
    case 'yesno':
      return Object.keys(r.answerMap ?? {}).length === (q.statements?.length ?? 0);
    case 'dropdown':
      return Object.keys(r.answerMap ?? {}).length === (q.blanks?.length ?? 0);
    default:
      return false;
  }
}

/** True when the learner gave any response at all, even an incomplete one. */
export function hasResponse(r: Response | undefined): boolean {
  return !!r && ((r.answer?.length ?? 0) > 0 || Object.keys(r.answerMap ?? {}).length > 0);
}

export interface Points {
  earned: number;
  possible: number;
}

/**
 * Exam-style points: multi-part questions earn one point per correct part, and
 * wrong parts cost nothing. Selecting more options than asked for cancels a
 * point per extra pick, so choosing everything earns nothing. An ordering
 * question is one point for the whole sequence.
 */
export function gradePoints(q: Question, r: Response | undefined): Points {
  switch (q.type) {
    case 'multiple': {
      const want = new Set(q.answer ?? []);
      const got = [...new Set(r?.answer ?? [])];
      const hits = got.filter((id) => want.has(id)).length;
      const extra = Math.max(0, got.length - want.size);
      return { earned: Math.max(0, hits - extra), possible: want.size };
    }
    case 'dragdrop-match':
    case 'yesno':
    case 'dropdown': {
      const want = Object.entries(q.answerMap ?? {});
      const got = r?.answerMap ?? {};
      return { earned: want.filter(([k, v]) => got[k] === v).length, possible: want.length };
    }
    default:
      return { earned: isCorrect(q, r) ? 1 : 0, possible: 1 };
  }
}

/** True when every part of the response is right (what practice and spaced review count). */
export function isCorrect(q: Question, r: Response | undefined): boolean {
  if (!r) return false;
  switch (q.type) {
    case 'single': {
      return r.answer?.length === 1 && r.answer[0] === q.answer?.[0];
    }
    case 'multiple': {
      const want = new Set(q.answer ?? []);
      const got = new Set(r.answer ?? []);
      if (want.size !== got.size) return false;
      for (const id of want) if (!got.has(id)) return false;
      return true;
    }
    case 'dragdrop-order': {
      const want = q.answer ?? [];
      const got = r.answer ?? [];
      return want.length === got.length && want.every((id, i) => got[i] === id);
    }
    case 'dragdrop-match':
    case 'yesno':
    case 'dropdown': {
      const want = q.answerMap ?? {};
      const got = r.answerMap ?? {};
      const keys = Object.keys(want);
      if (Object.keys(got).length !== keys.length) return false;
      return keys.every((k) => got[k] === want[k]);
    }
    default:
      return false;
  }
}
