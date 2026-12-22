import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { dayNumber } from '../utils/srs';
import { ProgressService } from './progress.service';

const KEYS = ['dp800.progress.v1', 'dp800.settings.v1', 'dp800.mocks.v1', 'dp800.cards.v1', 'dp800.activity.v1'];

describe('ProgressService spaced repetition', () => {
  let svc: ProgressService;
  const now = new Date(2026, 10, 17, 10, 0).getTime();
  const today = dayNumber(now);

  beforeEach(() => {
    KEYS.forEach((k) => localStorage.removeItem(k));
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    svc = TestBed.inject(ProgressService);
  });

  afterEach(() => KEYS.forEach((k) => localStorage.removeItem(k)));

  it('schedules attempts and lists due items', () => {
    svc.recordAttempt('q-wrong', 'sub-a', false, false, now);
    svc.recordAttempt('q-sure', 'sub-a', true, false, now);
    svc.recordAttempt('q-guess', 'sub-b', true, true, now);

    expect(svc.q('q-wrong')).toEqual(jasmine.objectContaining({ box: 1, dueDay: today + 1, attempts: 1 }));
    expect(svc.q('q-sure')).toEqual(jasmine.objectContaining({ box: 2, dueDay: today + 3 }));
    expect(svc.q('q-guess')).toEqual(jasmine.objectContaining({ box: 1, guessed: true }));

    expect(svc.dueItems(today)).toEqual([]);
    expect(svc.dueItems(today + 1).map((d) => d.id)).toEqual(['q-guess', 'q-wrong']);
    expect(svc.dueItems(today + 3).length).toBe(3);
    expect(svc.upcoming(7, today)).toEqual([2, 0, 1, 0, 0, 0, 0]);
    expect(svc.boxCounts()).toEqual([2, 1, 0, 0, 0]);
  });

  it('counts legacy wrong answers (no dueDay) as due today', () => {
    svc.progress.set({ old: { s: 'sub-a', attempts: 1, correct: 0, lastCorrect: false } });
    expect(svc.dueItems(today).map((d) => d.id)).toEqual(['old']);
  });

  it('exports version 2 and imports versions 1 and 2', () => {
    svc.recordAttempt('q1', 'sub-a', true, false, now);
    const exported = JSON.parse(svc.exportAll()) as { version: number };
    expect(exported.version).toBe(2);

    const v1 = JSON.stringify({
      format: 'dp800-progress',
      version: 1,
      progress: { legacy: { s: 'sub-a', attempts: 1, correct: 1, lastCorrect: true } },
    });
    expect(svc.importAll(v1)).toBeNull();
    expect(svc.q('legacy')?.attempts).toBe(1);
    expect(svc.q('q1')).toBeUndefined();

    expect(svc.importAll(JSON.stringify(exported))).toBeNull();
    expect(svc.q('q1')?.box).toBe(2);
  });

  it('hides answers once for settings saved while they were shown by default', () => {
    const load = (saved: object) => {
      localStorage.setItem('dp800.settings.v1', JSON.stringify(saved));
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
      return TestBed.inject(ProgressService);
    };
    svc = load({ theme: 'dark', locale: 'roman', showAnswers: true, showExamples: false });
    expect(svc.settings()).toEqual(
      jasmine.objectContaining({ theme: 'dark', locale: 'roman', showAnswers: false, showExamples: false }),
    );
    // Turned back on by the learner: stays on.
    svc.updateSettings({ showAnswers: true });
    expect(load(svc.settings()).settings().showAnswers).toBeTrue();
  });

  it('rejects files from a newer version', () => {
    const v3 = JSON.stringify({ format: 'dp800-progress', version: 3, progress: {} });
    expect(svc.importAll(v3)).toContain('newer version');
  });

  it('saves, trims and removes notes', () => {
    svc.setNote('q1', 'sub-a', '  check the isolation level  ');
    expect(svc.q('q1')?.note).toBe('check the isolation level');
    svc.setNote('q1', 'sub-a', 'x'.repeat(ProgressService.NOTE_MAX + 50));
    expect(svc.q('q1')?.note?.length).toBe(ProgressService.NOTE_MAX);
    svc.setNote('q1', 'sub-a', '   ');
    expect(svc.q('q1')?.note).toBeUndefined();
    expect(svc.q('q1')?.s).toBe('sub-a');
  });

  it('keeps notes when progress is reset', () => {
    svc.recordAttempt('q1', 'sub-a', false, false, now);
    svc.toggleBookmark('q1', 'sub-a');
    svc.setNote('q1', 'sub-a', 'my note');
    svc.recordAttempt('q2', 'sub-a', true, false, now);

    svc.resetQuestions(['q1', 'q2', 'missing']);

    expect(svc.q('q1')).toEqual({ s: 'sub-a', note: 'my note' });
    expect(svc.q('q2')).toBeUndefined();
    expect(svc.q('missing')).toBeUndefined();
    expect(svc.dueItems(today + 5)).toEqual([]);
  });

  it('schedules flashcards separately from questions and exports them', () => {
    svc.recordCard('card-1', 'sub-a', true, now);
    svc.recordCard('card-2', 'sub-a', false, now);
    expect(svc.cards()['card-1']).toEqual(jasmine.objectContaining({ box: 2, dueDay: today + 3, attempts: 1 }));
    expect(svc.cards()['card-2']).toEqual(jasmine.objectContaining({ box: 1, dueDay: today + 1 }));
    expect(svc.progress()).toEqual({});
    expect(svc.cardDueCount(today)).toBe(0);
    expect(svc.cardDueCount(today + 3)).toBe(2);

    const exported = svc.exportAll();
    svc.cards.set({});
    expect(svc.importAll(exported)).toBeNull();
    expect(Object.keys(svc.cards()).sort()).toEqual(['card-1', 'card-2']);
  });

  it('logs daily activity for new questions, repeats and cards', () => {
    svc.recordAttempt('q1', 'sub-a', false, false, now);
    svc.recordAttempt('q1', 'sub-a', true, false, now);
    svc.recordAttempt('q2', 'sub-a', true, false, now);
    svc.recordCard('c1', 'sub-a', true, now);
    svc.recordAttempt('q3', 'sub-a', true, false, now + 86_400_000);
    expect(svc.activity()[String(today)]).toEqual({ n: 3, q: 2, c: 1 });
    expect(svc.activity()[String(today + 1)]).toEqual({ n: 1, q: 1 });

    const exported = svc.exportAll();
    svc.activity.set({});
    expect(svc.importAll(exported)).toBeNull();
    expect(svc.activity()[String(today)].n).toBe(3);
  });
});
