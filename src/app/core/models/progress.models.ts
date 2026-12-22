import { Difficulty, QuestionType } from './content.models';

/** Per-question learner state, persisted in localStorage. */
export interface QuestionProgress {
  /** Subtopic id, denormalized so aggregates don't need the banks loaded. */
  s?: string;
  /** Marked read (auto on view when enabled, or manually). */
  read?: boolean;
  /** Number of attempts (practice, review, notebook and mock exams). */
  attempts?: number;
  /** Number of fully correct attempts. */
  correct?: number;
  /** Result of the most recent attempt. */
  lastCorrect?: boolean;
  bookmarked?: boolean;
  /** Spaced-repetition box (1–5); see core/utils/srs.ts. */
  box?: number;
  /** Local day number when the question is next due for review. */
  dueDay?: number;
  /** Timestamp (ms) of the most recent attempt. */
  lastAt?: number;
  /** The most recent attempt was marked as a guess. */
  guessed?: boolean;
  /** The learner's own note on this question (kept when progress is reset). */
  note?: string;
}

export type ProgressMap = Record<string, QuestionProgress>;

/** Spaced-repetition state of one flashcard, stored apart from question progress. */
export interface CardProgress {
  /** Subtopic id. */
  s: string;
  box?: number;
  dueDay?: number;
  lastAt?: number;
  /** "Knew it" on the last review. */
  lastCorrect?: boolean;
  attempts?: number;
}

export type CardMap = Record<string, CardProgress>;

/** What the learner did on one local day. */
export interface DayActivity {
  /** Question attempts (practice, review, notebook, mock exams). */
  n: number;
  /** Of those, questions attempted for the first time. */
  q?: number;
  /** Flashcard reviews. */
  c?: number;
}

/** Local day number (see core/utils/srs.ts dayNumber) -> activity. */
export type ActivityMap = Record<string, DayActivity>;

export interface PortalSettings {
  theme: 'system' | 'light' | 'dark';
  locale: string;
  /** Show answers/explanations by default in study mode. */
  showAnswers: boolean;
  /** Show related examples by default in study mode. */
  showExamples: boolean;
  /** Auto-mark questions read when viewed. */
  autoMarkRead: boolean;
  /** Planned exam date as YYYY-MM-DD (local), for the daily study plan. */
  examDate?: string;
  /** Settings revision (see upgradeSettings). */
  rev?: number;
}

export const DEFAULT_SETTINGS: PortalSettings = {
  theme: 'system',
  locale: 'en',
  showAnswers: false,
  showExamples: true,
  autoMarkRead: true,
};

const SETTINGS_REV = 2;

/**
 * Saved settings with defaults filled in. Before revision 2 answers were shown
 * by default, and that default was saved for everyone on first load, so it is
 * switched off once; turning it back on afterwards sticks.
 */
export function upgradeSettings(saved: Partial<PortalSettings>): PortalSettings {
  const settings: PortalSettings = { ...DEFAULT_SETTINGS, ...saved, rev: SETTINGS_REV };
  if ((saved.rev ?? 1) < SETTINGS_REV) settings.showAnswers = DEFAULT_SETTINGS.showAnswers;
  return settings;
}

/** Filters for practice sessions. Empty array / undefined = no filter. */
export interface PracticeFilters {
  difficulty: Difficulty[];
  types: QuestionType[];
  read?: boolean;
  attempted?: boolean;
  correct?: boolean;
  bookmarked?: boolean;
}

export interface MockAnswer {
  questionId: string;
  /** Learner response, same shape as Question.answer. */
  answer?: string[];
  /** Learner response, same shape as Question.answerMap. */
  answerMap?: Record<string, string>;
  flagged?: boolean;
  /** Graded on submit: every part right. */
  correct?: boolean;
  /** Points earned and available, graded on submit (format 2). */
  points?: number;
  maxPoints?: number;
}

export interface MockSectionStat {
  id: string;
  title: string;
  total: number;
  correct: number;
  /** Some but not all points (format 2). */
  partial?: number;
  wrong: number;
  unanswered: number;
  /** Points earned and available (format 2). */
  points?: number;
  maxPoints?: number;
}

export interface MockAttempt {
  id: string;
  /**
   * 2: options were shuffled (seeded by the attempt id), scored by points, and
   * the answers were also recorded as question progress. Missing on older attempts,
   * which showed the right answer first.
   */
  format?: 2;
  startedAt: number;
  finishedAt?: number;
  /** Seconds the learner actually used. */
  timeUsedSec?: number;
  durationMinutes: number;
  questionIds: string[];
  /** questionId -> subtopicId, so review can lazily reload the banks. */
  questionSubtopics: Record<string, string>;
  answers: Record<string, MockAnswer>;
  /** True when "Focus on my weak areas" boosted sampling. */
  weakFocused?: boolean;
  /** Subtopic ids that received boosted sampling. */
  boostedSubtopics?: string[];
  submitted?: boolean;
  autoSubmitted?: boolean;
  /** Scaled score 1–1000 (estimate). */
  score?: number;
  passed?: boolean;
  totalCorrect?: number;
  points?: number;
  maxPoints?: number;
  byDomain?: MockSectionStat[];
  byTopic?: MockSectionStat[];
  bySubtopic?: MockSectionStat[];
}
