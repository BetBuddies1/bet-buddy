import type { Question } from './types';

type FamilyQueue = {
  questions: Question[];
  nextIndex: number;
};

export const activityNames = { describe: 'Umschreiben', drawing: 'Zeichnen', flags: 'Flaggen', pantomime: 'Pantomime' } as const;

export function isActivity(question: Question): question is Question & { type: keyof typeof activityNames } {
  return Object.hasOwn(activityNames, question.type);
}

/** Physical tasks share one slot regardless of tracker type. */
export function partyMode(q: Question) {
  return isActivity(q) ? q.type : q.category === 'koerperlich' ? 'physical' : null;
}

export function partyActivityCount(rounds: number, games: number, hasTopics: boolean) {
  if (!games) return 0;
  if (!hasTopics) return rounds;
  if (games === 1) return Math.max(1, Math.floor(rounds / 3));
  return Math.min(Math.max(1, rounds - 2), Math.max(games, Math.floor(rounds / 2)));
}

/** Shuffle modes independently of the size of their question banks. */
export function mixPartyRounds(deck: Question[], rounds: number, random = Math.random,
  previousModes: ReadonlySet<string> = new Set()): Question[] {
  const games = new Map<string, Question[]>();
  const topics: Question[] = [];
  for (const q of deck) {
    const mode = partyMode(q);
    if (!mode) { topics.push(q); continue; }
    if (!games.has(mode)) games.set(mode, []);
    games.get(mode)!.push(q);
  }
  if (rounds <= 0 || !games.size || (!topics.length && games.size === 1)) return deck.slice();

  const count = partyActivityCount(rounds, games.size, topics.length > 0);
  // A random phase evenly distributes both kinds of slots. With equal numbers
  // switch parity once so both teams can open a mini-game.
  const phase = Math.floor(random() * rounds);
  const switchAt = 2 * Math.floor(rounds / 4);
  const slots = Array.from({ length: rounds }, (_, i) => {
    const play = (phase + i * count) % rounds < count;
    return count * 2 === rounds && i >= switchAt ? !play : play;
  });

  const modes = [...games.keys()];
  const used = new Map<string, number>();
  const opening: Question[] = [];
  let queue: string[] = [];
  let lastMode = '';
  let topicIndex = 0;
  for (const play of slots) {
    if (!play) {
      // Prefer a new topic, keeping the existing family order where possible.
      const last = opening.at(-1);
      const index = topics.findIndex((q, i) => i >= topicIndex && q.category !== last?.category);
      if (index > topicIndex) topics.splice(topicIndex, 0, ...topics.splice(index, 1));
      opening.push(topics[topicIndex++]);
      if (topicIndex === topics.length) topicIndex = 0;
      continue;
    }
    if (!queue.length) {
      queue = [...modes];
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
      if (!lastMode && count < modes.length) {
        queue.sort((a, b) => Number(previousModes.has(a)) - Number(previousModes.has(b)));
      }
      if (queue.length > 1 && queue[0] === lastMode) queue.push(queue.shift()!);
    }
    const mode = queue.shift()!;
    const pool = games.get(mode)!;
    const index = used.get(mode) ?? 0;
    opening.push(pool[index % pool.length]);
    used.set(mode, index + 1);
    lastMode = mode;
  }

  // Keep the remaining questions available for manual skips. A repeated game
  // represents a new shuffled set of cards, never a repeated static answer.
  const planned = new Set(opening);
  return [...opening, ...deck.filter(q => !planned.has(q))];
}

/**
 * Balance an already shuffled, filtered pool by semantic family. Each family gets
 * one turn per pass, so a large variant family cannot dominate the first rounds.
 * Family order follows its first occurrence in the input; variants retain their
 * input order except for a preferred first representative. Nothing is discarded.
 */
export function arrangeQuestionDeck(questions: Question[]): Question[] {
  const families = new Map<string | symbol, FamilyQueue>();

  for (const question of questions) {
    // A separate symbol keeps every untagged question independent, including one
    // whose id happens to equal another question's family name.
    const familyKey = question.topicFamily ?? Symbol();
    let family = families.get(familyKey);
    if (!family) {
      family = { questions: [], nextIndex: 0 };
      families.set(familyKey, family);
    }
    family.questions.push(question);
  }

  for (const family of families.values()) {
    const preferredIndex = family.questions.findIndex((question) => question.preferredInFamily);
    if (preferredIndex > 0) {
      const [preferred] = family.questions.splice(preferredIndex, 1);
      family.questions.unshift(preferred);
    }
  }

  const arranged: Question[] = [];
  while (arranged.length < questions.length) {
    for (const family of families.values()) {
      if (family.nextIndex < family.questions.length) {
        arranged.push(family.questions[family.nextIndex]);
        family.nextIndex += 1;
      }
    }
  }
  return arranged;
}
