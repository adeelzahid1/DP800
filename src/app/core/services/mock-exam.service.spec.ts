import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Question } from '../models/content.models';
import { MockAttempt } from '../models/progress.models';
import { notebookEntries } from '../utils/notebook';
import { ContentService } from './content.service';
import { MockExamService } from './mock-exam.service';
import { ProgressService } from './progress.service';

const KEYS = ['progress', 'settings', 'mocks', 'mock.active', 'cards', 'activity'].map((k) => `dp800.${k}.v1`);
const clear = () => KEYS.forEach((k) => localStorage.removeItem(k));

const opts = (...ids: string[]) => ids.map((id) => ({ id, text: { en: id } }));
const base = { domain: 'dom', topic: 'top', subtopic: 'sub', difficulty: 'easy', text: { en: '?' }, explanation: { en: '' } } as const;
const questions: Question[] = [
  { ...base, sources: [], id: 'right', type: 'single', options: opts('a', 'b', 'c', 'd'), answer: ['a'] },
  { ...base, sources: [], id: 'wrong', type: 'single', options: opts('a', 'b', 'c', 'd'), answer: ['a'] },
  { ...base, sources: [], id: 'skipped', type: 'single', options: opts('a', 'b', 'c', 'd'), answer: ['a'] },
  {
    ...base,
    sources: [],
    id: 'partial',
    type: 'yesno',
    statements: opts('s1', 's2', 's3'),
    answerMap: { s1: 'yes', s2: 'no', s3: 'no' },
  },
];
const subtopic = { id: 'sub', title: { en: 'Sub' }, lessonFile: '', questionFile: 'x', questionCount: questions.length };
const topic = { id: 'top', title: { en: 'Top' }, subtopics: [subtopic] };
const domain = { id: 'dom', title: { en: 'Dom' }, weightLow: 1, weightHigh: 1, examWeight: 1, topics: [topic] };

describe('MockExamService', () => {
  let mock: MockExamService;
  let progress: ProgressService;

  const create = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: ContentService,
          useValue: {
            manifest: signal({ version: 1, locales: [], domains: [domain] }),
            refById: signal(new Map([['sub', { domain, topic, subtopic, index: 0 }]])),
            getBank: () => Promise.resolve({ subtopic: 'sub', questions }),
          },
        },
      ],
    });
    mock = TestBed.inject(MockExamService);
    progress = TestBed.inject(ProgressService);
  };
  const order = () => mock.active()!.questions.map((q) => q.id + (q.options ?? []).map((o) => o.id).join(''));
  const answerAndSubmit = () => {
    mock.setAnswer('right', { answer: ['a'] });
    mock.setAnswer('wrong', { answer: ['b'] });
    mock.setAnswer('partial', { answerMap: { s1: 'yes', s2: 'no', s3: 'yes' } });
    return mock.submit()!;
  };

  beforeEach(() => {
    clear();
    create();
  });
  afterEach(() => {
    mock.abandon();
    clear();
  });

  it('scores by points on the 1–1000 scale', async () => {
    await mock.buildExam(4, false);
    const a = answerAndSubmit();
    expect([a.points, a.maxPoints, a.totalCorrect]).toEqual([3, 6, 1]);
    expect(a.score).toBe(500);
    expect(a.passed).toBeFalse();
    expect(a.byDomain![0]).toEqual(
      jasmine.objectContaining({ total: 4, correct: 1, partial: 1, wrong: 1, unanswered: 1, points: 3, maxPoints: 6 }),
    );
  });

  it('sends mistakes to spaced review and the notebook, but not skipped questions', async () => {
    await mock.buildExam(4, false);
    answerAndSubmit();
    expect(notebookEntries(progress.progress()).map((e) => e.id).sort()).toEqual(['partial', 'wrong']);
    expect(progress.q('wrong')?.dueDay).toBeDefined();
    expect(progress.q('right')?.lastCorrect).toBeTrue();
    expect(progress.q('skipped')).toBeUndefined();
  });

  it('counts each mock answer once in the accuracy per subtopic', async () => {
    await mock.buildExam(4, false);
    answerAndSubmit();
    expect(mock.combinedAccuracy()['sub']).toEqual({ attempts: 4, correct: 1 });
  });

  it('still counts attempts from before answers were recorded', () => {
    const old: MockAttempt = {
      id: 'mock-old',
      startedAt: 0,
      durationMinutes: 120,
      questionIds: ['right', 'wrong'],
      questionSubtopics: { right: 'sub', wrong: 'sub' },
      answers: {
        right: { questionId: 'right', answer: ['a'], correct: true },
        wrong: { questionId: 'wrong', answer: ['b'], correct: false },
      },
      submitted: true,
    };
    progress.saveMockAttempt(old);
    expect(mock.combinedAccuracy()['sub']).toEqual({ attempts: 2, correct: 1 });
  });

  it('keeps the option order when an exam is resumed', async () => {
    await mock.buildExam(4, false);
    const before = order();
    create();
    expect(await mock.resume()).toBeTrue();
    expect(order()).toEqual(before);
  });
});
