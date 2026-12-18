export type ChallengeState = {
  status: 'ready' | 'running' | 'checking' | 'review';
  count: number;
  secondsLeft: number;
  startedAtMs: number | null;
  /** Active time consumed before the current segment; checking time never accumulates. */
  elapsedMs?: number;
  totalSeconds: number;
  drawingCategory?: string;
};
