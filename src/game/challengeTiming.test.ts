import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createReadyChallengeState,
  drawDrawingCategory,
  getCurrentChallengeTiming,
  isFinalCountdown,
  pauseChallengeForCheck,
  resumeChallengeAfterCheck,
} from './challengeTiming';
import type { ChallengeState } from './challengeTypes';
import type { Question } from './types';

afterEach(() => vi.restoreAllMocks());

const runningState = (overrides: Partial<ChallengeState> = {}): ChallengeState => ({
  status: 'running',
  count: 3,
  secondsLeft: 30,
  startedAtMs: 1000,
  totalSeconds: 30,
  ...overrides,
});

describe('challengeTiming', () => {
  it('only highlights the last five seconds of an active countdown', () => {
    for (const secondsLeft of [1, 2, 3, 4, 5]) expect(isFinalCountdown(runningState({ secondsLeft }))).toBe(true);
    for (const secondsLeft of [0, 6, 30]) expect(isFinalCountdown(runningState({ secondsLeft }))).toBe(false);
    for (const status of ['ready', 'checking', 'review'] as const) {
      expect(isFinalCountdown(runningState({ secondsLeft: 3, status }))).toBe(false);
    }
    // A snapshot freezes time in place without losing the highlight.
    expect(isFinalCountdown(runningState({ secondsLeft: 1, startedAtMs: null }))).toBe(true);
  });
  it('rotates through drawing topics even with a constant random source', () => {
    const recent: string[] = [];
    for (let i = 0; i < 10; i++) {
      const topic = drawDrawingCategory(() => 0, recent);
      expect(recent.slice(0, 3)).not.toContain(topic);
      recent.unshift(topic);
    }
  });

  it('draws a concrete category for category-based drawing challenges', () => {
    const drawingQuestion: Question = {
      id: 'q-kreativ-zeichnen-kategorie',
      text: 'Wie viele Begriffe aus einer gezogenen Kategorie kann dein Buddy zeichnen?',
      category: 'spiele-kreativitaet',
      timeLimit: 60,
      type: 'drawing',
      drawingPrompt: 'category',
    };

    expect(createReadyChallengeState(drawingQuestion, 2, () => 0)).toMatchObject({
      count: 0,
      drawingCategory: 'Gegenstände',
      secondsLeft: 60,
      status: 'ready',
      totalSeconds: 60,
    });
  });

  it('does not add a random drawing category to fixed drawing prompts', () => {
    const logosQuestion: Question = {
      id: 'q-kreativ-logos-zeichnen',
      text: 'Wie viele Markenlogos kann dein Buddy so zeichnen, dass sein Team sie errät?',
      category: 'spiele-kreativitaet',
      timeLimit: 60,
      type: 'drawing',
    };

    expect(createReadyChallengeState(logosQuestion, 2, () => 0).drawingCategory).toBeUndefined();
  });

  it('keeps the category announced before bidding instead of drawing another one', () => {
    const question: Question = {
      id: 'q-kreativ-zeichnen-kategorie', text: 'Zeichnen', category: 'spiele-kreativitaet',
      timeLimit: 60, type: 'drawing', drawingPrompt: 'category',
    };
    expect(createReadyChallengeState(question, 3, () => 0, 'Berufe')).toMatchObject({
      drawingCategory: 'Berufe', count: 0, secondsLeft: 60, status: 'ready',
    });
  });

  it('keeps unpaused timing compatible with existing duration and drawing states', () => {
    const duration = runningState({ totalSeconds: 45, secondsLeft: 45 });
    const drawing = runningState({ totalSeconds: 60, secondsLeft: 60, drawingCategory: 'Tiere' });
    expect(getCurrentChallengeTiming(duration, 10999)).toEqual({ elapsedSeconds: 9, secondsLeft: 36 });
    expect(getCurrentChallengeTiming(drawing, 11000)).toEqual({ elapsedSeconds: 10, secondsLeft: 50 });
    expect(getCurrentChallengeTiming(duration, 999)).toEqual({ elapsedSeconds: 0, secondsLeft: 45 });
    expect(getCurrentChallengeTiming({ ...duration, status: 'review', startedAtMs: null, count: 12, secondsLeft: 33 }, 99999))
      .toEqual({ elapsedSeconds: 12, secondsLeft: 33 });
  });

  it('freezes exact active milliseconds while arbitrary wall-clock time passes during checking', () => {
    const paused = pauseChallengeForCheck(runningState(), 4751);
    expect(paused).toMatchObject({ status: 'checking', elapsedMs: 3751, secondsLeft: 27, startedAtMs: null, count: 3 });
    expect(getCurrentChallengeTiming(paused, 4751)).toEqual({ elapsedSeconds: 3, secondsLeft: 27 });
    expect(getCurrentChallengeTiming(paused, 1_000_000)).toEqual({ elapsedSeconds: 3, secondsLeft: 27 });

    const resumed = resumeChallengeAfterCheck(paused, 1_000_000);
    expect(getCurrentChallengeTiming(resumed, 1_000_249)).toEqual({ elapsedSeconds: 4, secondsLeft: 26 });
  });

  it('expires after thirty active seconds irrespective of checking time', () => {
    const paused = pauseChallengeForCheck(runningState(), 6000);
    const resumed = resumeChallengeAfterCheck(paused, 106000);
    expect(getCurrentChallengeTiming(resumed, 130999)).toEqual({ elapsedSeconds: 29, secondsLeft: 1 });
    expect(getCurrentChallengeTiming(resumed, 131000)).toEqual({ elapsedSeconds: 30, secondsLeft: 0 });
    expect(pauseChallengeForCheck(resumed, 131000)).toMatchObject({ status: 'review', elapsedMs: 30000, secondsLeft: 0, startedAtMs: null });
  });

  it('never gives rounding credit even after one hundred fractional pause and resume cycles', () => {
    let state = runningState();
    let now = 1000;
    for (let index = 0; index < 100; index += 1) {
      now += 237;
      state = pauseChallengeForCheck(state, now);
      expect(state.elapsedMs).toBe((index + 1) * 237);
      now += 5500;
      state = resumeChallengeAfterCheck(state, now);
    }

    now += 6299;
    state = pauseChallengeForCheck(state, now);
    expect(state).toMatchObject({ status: 'checking', elapsedMs: 29999, secondsLeft: 1 });
    now += 60000;
    state = resumeChallengeAfterCheck(state, now);
    expect(getCurrentChallengeTiming(state, now)).toEqual({ elapsedSeconds: 29, secondsLeft: 1 });
    expect(getCurrentChallengeTiming(state, now + 1)).toEqual({ elapsedSeconds: 30, secondsLeft: 0 });
  });

  it('sends late checks directly to review without extending the deadline', () => {
    const late = pauseChallengeForCheck(runningState(), 40000);
    expect(late).toMatchObject({ status: 'review', elapsedMs: 30000, secondsLeft: 0, startedAtMs: null });
    expect(resumeChallengeAfterCheck(late, 50000)).toBe(late);
    expect(getCurrentChallengeTiming(late, 60000)).toEqual({ elapsedSeconds: 30, secondsLeft: 0 });
  });

  it('makes duplicate pause and resume actions idempotent without resetting the active segment', () => {
    const paused = pauseChallengeForCheck(runningState(), 2250);
    expect(pauseChallengeForCheck(paused, 99999)).toBe(paused);
    const resumed = resumeChallengeAfterCheck(paused, 100000);
    expect(resumeChallengeAfterCheck(resumed, 100500)).toBe(resumed);
    expect(getCurrentChallengeTiming(resumed, 100750)).toEqual({ elapsedSeconds: 2, secondsLeft: 28 });

    const ready = { ...runningState(), status: 'ready' as const, startedAtMs: null };
    expect(pauseChallengeForCheck(ready, 99999)).toBe(ready);
    expect(resumeChallengeAfterCheck(ready, 99999)).toBe(ready);
  });

  it('cannot resume an already exhausted checking state', () => {
    const exhausted = runningState({ status: 'checking', elapsedMs: 30000, startedAtMs: null, secondsLeft: 0 });
    expect(resumeChallengeAfterCheck(exhausted, 80000)).toMatchObject({ status: 'review', elapsedMs: 30000, startedAtMs: null, secondsLeft: 0 });
  });

  it('defaults to the current clock for normal callers', () => {
    vi.spyOn(Date, 'now').mockReturnValue(4123);
    const paused = pauseChallengeForCheck(runningState());
    expect(paused.elapsedMs).toBe(3123);
    expect(getCurrentChallengeTiming(paused)).toEqual({ elapsedSeconds: 3, secondsLeft: 27 });
    vi.spyOn(Date, 'now').mockReturnValue(20000);
    expect(resumeChallengeAfterCheck(paused).startedAtMs).toBe(20000);
  });
});
