import type { ChallengeState } from './challengeTypes';
import { getInitialChallengeSeconds } from './formatters';
import type { Question } from './types';

export const drawingCategoryOptions = [
  'Gegenstände',
  'Sport',
  'Tiere',
  'Berufe',
] as const;

export function createReadyChallengeState(
  question: Question,
  currentBid: number,
  random = Math.random,
  preparedDrawingCategory?: string,
): ChallengeState {
  const seconds = getInitialChallengeSeconds(question, currentBid);
  const drawingCategory =
    question.type === 'drawing' && question.drawingPrompt === 'category'
      ? preparedDrawingCategory ?? drawDrawingCategory(random)
      : undefined;

  return {
    count: 0,
    ...(drawingCategory !== undefined ? { drawingCategory } : {}),
    secondsLeft: seconds,
    startedAtMs: null,
    elapsedMs: 0,
    status: 'ready',
    totalSeconds: seconds,
  };
}

export function drawDrawingCategory(random: () => number = Math.random, recent: readonly string[] = []) {
  const excluded = recent.slice(0, drawingCategoryOptions.length - 1);
  const choices = drawingCategoryOptions.filter(name => !excluded.includes(name));
  return choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
}

export function isFinalCountdown(state: ChallengeState) {
  return state.status === 'running' && state.secondsLeft > 0 && state.secondsLeft <= 5;
}

function getElapsedChallengeMs(challengeState: ChallengeState, now: number) {
  const elapsedBeforeSegment = challengeState.elapsedMs ?? (
    challengeState.startedAtMs === null
      ? (challengeState.totalSeconds - challengeState.secondsLeft) * 1000
      : 0
  );
  const activeSegment = challengeState.startedAtMs === null
    ? 0
    : Math.max(0, now - challengeState.startedAtMs);

  return Math.min(
    challengeState.totalSeconds * 1000,
    Math.max(0, elapsedBeforeSegment) + activeSegment,
  );
}

export function getCurrentChallengeTiming(challengeState: ChallengeState, now = Date.now()) {
  if (challengeState.startedAtMs === null && challengeState.elapsedMs === undefined) {
    // Preserve pre-existing ready/review states that do not yet store active milliseconds.
    return {
      elapsedSeconds: challengeState.count,
      secondsLeft: challengeState.secondsLeft,
    };
  }

  const elapsedMs = getElapsedChallengeMs(challengeState, now);

  return {
    elapsedSeconds: Math.floor(elapsedMs / 1000),
    secondsLeft: Math.ceil((challengeState.totalSeconds * 1000 - elapsedMs) / 1000),
  };
}

/** Freeze the exact active duration before checking an answer, without rounding credit. */
export function pauseChallengeForCheck(challengeState: ChallengeState, now = Date.now()): ChallengeState {
  if (challengeState.status !== 'running') return challengeState;

  const elapsedMs = getElapsedChallengeMs(challengeState, now);
  const secondsLeft = Math.ceil((challengeState.totalSeconds * 1000 - elapsedMs) / 1000);
  return {
    ...challengeState,
    elapsedMs,
    secondsLeft,
    startedAtMs: null,
    status: secondsLeft === 0 ? 'review' : 'checking',
  };
}

/** Begin a new active segment; time spent checking never contributes to the timer. */
export function resumeChallengeAfterCheck(challengeState: ChallengeState, now = Date.now()): ChallengeState {
  if (challengeState.status !== 'checking') return challengeState;

  const elapsedMs = getElapsedChallengeMs({ ...challengeState, startedAtMs: null }, now);
  const secondsLeft = Math.ceil((challengeState.totalSeconds * 1000 - elapsedMs) / 1000);
  return {
    ...challengeState,
    elapsedMs,
    secondsLeft,
    startedAtMs: secondsLeft === 0 ? null : now,
    status: secondsLeft === 0 ? 'review' : 'running',
  };
}
