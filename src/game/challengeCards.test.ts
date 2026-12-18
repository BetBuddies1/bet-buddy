// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createChallengeCardDeck, getChallengeCardCount } from './challengeCards';
import type { Question } from './types';

const question = (type: Question['type']): Question => ({ id: 'test', text: '', category: 'natur-wissen', type, timeLimit: 30 });

describe('challenge card pools', () => {
  it.each(['flags', 'pantomime', 'describe'] as const)('has unique offline %s cards and a matching achievable bid limit', (type) => {
    const cards = createChallengeCardDeck(question(type), () => .5);
    expect(cards.length).toBeGreaterThan(5);
    expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length);
    expect(new Set(cards.map((card) => card.answer)).size).toBe(cards.length);
    expect(getChallengeCardCount(question(type))).toBe(cards.length);
    for (const card of cards) {
      const asset = card.image;
      if (asset) {
        const path = `public/challenges/${asset.split('/challenges/')[1]}`;
        expect(existsSync(path), path).toBe(true);
        const contents = readFileSync(path);
        expect(contents.length).toBeGreaterThan(100);
        expect(contents.toString()).toContain('<svg');
        expect(contents.toString()).not.toContain('<script');
      }
    }
  });

  it('gives each description three distinct forbidden clues', () => {
    const cards = createChallengeCardDeck(question('describe'));
    expect(cards).toHaveLength(40);
    for (const card of cards) {
      expect(card.forbidden).toHaveLength(3);
      expect(new Set([card.answer, ...card.forbidden!].map(word => word.toLowerCase())).size).toBe(4);
    }
  });

  it('offers a full set of silent scenes with no recordings or pictures', () => {
    const scenes = createChallengeCardDeck(question('pantomime'));
    expect(scenes).toHaveLength(32);
    expect(scenes.every(card => !card.image && card.answer.startsWith('Du ') && !card.answer.includes(' und '))).toBe(true);
    expect(scenes.every(card => card.answer.length <= 48)).toBe(true);
  });

  it('prefers unseen cards on replay and keeps older cards available after the fresh ones', () => {
    const flags = question('flags');
    const order = createChallengeCardDeck(flags, () => .9, ['fr', 'it', 'de']).map(card => card.id);
    expect(order.slice(-3)).toEqual(['fr', 'it', 'de']);
    expect(order).toHaveLength(getChallengeCardCount(flags));
  });

  it('returns fresh decks without mutating the pool and excludes non-card challenges', () => {
    const first = createChallengeCardDeck(question('flags'), () => 0);
    const second = createChallengeCardDeck(question('flags'), () => 0);
    first.pop();
    expect(second.length).toBe(getChallengeCardCount(question('flags')));
    expect(createChallengeCardDeck(question('count'))).toEqual([]);
  });
});
