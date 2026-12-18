import { describe, expect, it } from 'vitest';
import { advanceCardQueue, createCardQueue } from './cardRotation';

describe('challenge card rotation', () => {
  it('keeps skipped cards behind every other pending card and never returns a solved card', () => {
    const deck = ['Hund', 'Katze', 'Kuh'];
    let queue = createCardQueue(deck, (card) => card);
    queue = advanceCardQueue(queue, 'skipped');
    expect(queue).toEqual(['Katze', 'Kuh', 'Hund']);
    queue = advanceCardQueue(queue, 'solved');
    expect(queue).toEqual(['Kuh', 'Hund']);
    queue = advanceCardQueue(queue, 'skipped');
    expect(queue).toEqual(['Hund', 'Kuh']);
    queue = advanceCardQueue(queue, 'skipped');
    expect(queue).toEqual(['Kuh', 'Hund']);
    expect(deck).toEqual(['Hund', 'Katze', 'Kuh']);
  });

  it('permits unlimited retries of the last unsolved card and ends only when it is solved', () => {
    let queue = ['Hund'];
    for (let attempt = 0; attempt < 20; attempt += 1) {
      queue = advanceCardQueue(queue, 'skipped');
      expect(queue).toEqual(['Hund']);
    }
    expect(advanceCardQueue(queue, 'solved')).toEqual([]);
    expect(advanceCardQueue([], 'skipped')).toEqual([]);
  });

  it('removes duplicate answer IDs before play even when card objects differ', () => {
    const cards = [{ id: 'hund', label: 'Hund' }, { id: 'hund', label: 'Dog' }, { id: 'kuh', label: 'Kuh' }];
    expect(createCardQueue(cards, (card) => card.id)).toEqual([cards[0], cards[2]]);
  });
});
