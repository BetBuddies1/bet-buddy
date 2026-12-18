/** Creates an independent queue with one card per answer, preserving deck order. */
export function createCardQueue<T>(cards: readonly T[], getKey: (card: T) => string): T[] {
  const seen = new Set<string>();
  return cards.filter((card) => {
    const key = getKey(card);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Keep the shuffle for new cards, then reuse shown ones oldest first, without shrinking the bid limit. */
export function preferUnseen<T>(shuffled: T[], key: (card: T) => string, history: readonly string[]): T[] {
  if (!history.length) return shuffled;
  const order = new Map(history.map((id, i) => [id, i]));
  return shuffled.sort((a, b) => (order.get(key(a)) ?? -1) - (order.get(key(b)) ?? -1));
}

/** Solved cards leave the challenge; skipped cards return after the other pending cards. */
export function advanceCardQueue<T>(
  queue: readonly T[],
  outcome: 'solved' | 'skipped',
): T[] {
  if (queue.length === 0) return [];
  const [current, ...remaining] = queue;
  return outcome === 'solved' ? remaining : [...remaining, current];
}
