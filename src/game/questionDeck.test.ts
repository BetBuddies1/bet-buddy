import { describe, expect, it } from 'vitest';
import {
  createQuestionDeck,
  filterQuestionsByCategories,
  filterQuestionsForReplay,
  findNextPlayableQuestionIndex,
  getQuestionBank,
} from './questionDeck';
import { defaultSelectedCategories } from './categories';
import { isActivity, mixPartyRounds, partyMode } from './questionOrdering';
import type { Question } from './types';

describe('questionDeck', () => {
  it('contains local questions from multiple categories', () => {
    const questions = getQuestionBank();
    const categories = new Set(questions.map((question) => question.category));

    expect(questions).toHaveLength(310);
    expect(categories).toEqual(
      new Set([
        'medien-popkultur',
        'woerter-namen',
        'essen-trinken',
        'welt-orte',
        'natur-wissen',
        'sport-freizeit',
        'beruf-gesellschaft',
        'zuhause-alltag',
        'marken-technik',
        'geschichte-kultur',
        'spiele-kreativitaet',
        'flaggen', 'pantomime', 'zeichnen', 'umschreiben',
        'koerperlich',
      ]),
    );
  });

  it('keeps the curated catalogue balanced across all agreed categories', () => {
    const questions = getQuestionBank();
    const counts = questions.reduce<Record<string, number>>((categoryCounts, question) => {
      categoryCounts[question.category] = (categoryCounts[question.category] ?? 0) + 1;
      return categoryCounts;
    }, {});

    expect(counts).toMatchObject({
      'medien-popkultur': 24,
      'woerter-namen': 51,
      'essen-trinken': 43,
      'welt-orte': 49,
      'natur-wissen': 17,
      'sport-freizeit': 18,
      'beruf-gesellschaft': 19,
      'zuhause-alltag': 20,
      'marken-technik': 16,
      'geschichte-kultur': 25,
      'spiele-kreativitaet': 9,
      flaggen: 1,
      umschreiben: 1,
      pantomime: 1,
      zeichnen: 1,
      koerperlich: 15,
    });
  });

  it('removes all 26 rejected prompts while retaining gym equipment', () => {
    const questions = getQuestionBank();
    const removedIds = [
      'candidate-allgemeinwissen-memes', 'q-allgemeinwissen-filme-zahl',
      'candidate-allgemeinwissen-podcasts', 'review-allgemeinwissen-superkraefte',
      'q-allgemeinwissen-videospiel-franchises', 'q-allgemeinwissen-dateiendungen',
      'candidate-essen-trinken-stullen-belag', 'candidate-essen-trinken-kuehlschrank-inhalte',
      'candidate-essen-trinken-hauptgerichte', 'candidate-sport-freizeit-urlaub-aktivitaeten',
      'candidate-sport-freizeit-kraftuebungen-fitnessstudio', 'candidate-allgemeinwissen-krimi-rollen',
      'candidate-allgemeinwissen-buerobedarf', 'review-allgemeinwissen-dinge-im-auto',
      'review-allgemeinwissen-dinge-im-rucksack', 'review-allgemeinwissen-dinge-im-wohnzimmer',
      'candidate-allgemeinwissen-luxusartikel', 'candidate-allgemeinwissen-schlafzimmermoebel',
      'candidate-allgemeinwissen-raeume-im-haus', 'q-kreativ-runde-dinge',
      'candidate-allgemeinwissen-schmuckstuecke', 'q-geschichte-personen-altes-rom',
      'q-geschichte-komponierende', 'candidate-spiele-kreativitaet-handyspiele',
      'candidate-spiele-kreativitaet-draussen-spielen', 'candidate-spiele-kreativitaet-ohne-material',
    ];
    const ids = new Set(questions.map((question) => question.id));
    expect(removedIds.filter((id) => ids.has(id))).toEqual([]);
    expect(ids.has('candidate-sport-freizeit-fitnessstudio-dinge')).toBe(true);
  });

  it('uses unique ids and question texts without explicitly rejected prompts', () => {
    const questions = getQuestionBank();
    const ids = questions.map((question) => question.id);
    const texts = questions.map((question) => question.text);

    expect(new Set(ids)).toHaveLength(ids.length);
    expect(new Set(texts)).toHaveLength(texts.length);
    expect(texts.every((text) => /^Wie (viele|oft) /.test(text))).toBe(true);
    expect(texts.some((text) => text.includes('Magnificent Seven'))).toBe(false);
  });

  it('marks curated special questions and excludes them unless explicitly requested', () => {
    const questions = getQuestionBank();
    const specialQuestionIds = questions
      .filter((question) => question.isSpecial)
      .map((question) => question.id);
    const mixedQuestions: Question[] = [
      {
        id: 'special-test-question',
        text: 'Wie viele spezielle Testantworten kann dein Buddy nennen?',
        category: 'medien-popkultur',
        timeLimit: 30,
        type: 'count',
        isSpecial: true,
      },
      {
        id: 'normal-test-question',
        text: 'Wie viele normale Testantworten kann dein Buddy nennen?',
        category: 'medien-popkultur',
        timeLimit: 30,
        type: 'count',
      },
    ];

    expect(specialQuestionIds).toHaveLength(39);
    expect(specialQuestionIds).toContain('candidate-essen-trinken-weinsorten');
    expect(specialQuestionIds).toContain('q-allgemeinwissen-harry-potter-zaubersprueche');
    expect(specialQuestionIds).toContain('candidate-allgemeinwissen-ikea-produktnamen');
    expect(specialQuestionIds).not.toContain('candidate-allgemeinwissen-hochzeitsjubilaeen');
    expect(filterQuestionsByCategories(mixedQuestions, ['medien-popkultur']).map((question) => question.id)).toEqual([
      'normal-test-question',
    ]);
    expect(
      filterQuestionsByCategories(mixedQuestions, ['medien-popkultur'], {
        includeSpecialQuestions: true,
      }).map((question) => question.id),
    ).toEqual(['special-test-question', 'normal-test-question']);
  });

  it('keeps prompts concrete enough for quick table scoring', () => {
    const questions = getQuestionBank();
    const rejectedFragments = [
      'Dinosaurierarten',
    ];

    rejectedFragments.forEach((fragment) => {
      expect(questions.some((question) => question.text.includes(fragment))).toBe(false);
    });
  });

  it('keeps intentionally restored expert and table prompts in the catalogue', () => {
    const questions = getQuestionBank();

    expect(questions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: 'Wie viele Nobelpreisträgerinnen oder Nobelpreisträger kann dein Buddy nennen?',
        }),
        expect.objectContaining({
          text: 'Wie viele bekannte Milliardärinnen oder Milliardäre kann dein Buddy nennen?',
        }),
        expect.objectContaining({
          text: 'Wie viele Fernsehserien kann dein Buddy nennen?',
        }),
        expect.objectContaining({
          text: 'Wie viele deutsche Autokennzeichen-Kürzel kann dein Buddy nennen?',
        }),
        expect.objectContaining({
          text: 'Wie viele Weltwunder der Antike oder der Neuzeit kann dein Buddy nennen?',
        }),
        expect.objectContaining({
          text: 'Wie viele Begriffe aus der gezogenen Zeichen-Kategorie kann dein Buddy in 1 Minute so zeichnen, dass sein Team sie errät?',
          timeLimit: 60,
          type: 'drawing',
          drawingPrompt: 'category',
        }),
        expect.objectContaining({
          text: 'Wie viele Biersorten kann dein Buddy nennen?',
        }),
        expect.objectContaining({
          text: 'Wie viele Mineralwassermarken kann dein Buddy nennen?',
        }),
      ]),
    );
  });

  it('marks questions with the challenge mode they need in the app', () => {
    const questions = getQuestionBank();
    const questionTypes = new Set(questions.map((question) => question.type));
    const questionsByType = questions.reduce<Record<string, typeof questions>>(
      (groupedQuestions, question) => {
        groupedQuestions[question.type] = groupedQuestions[question.type] ?? [];
        groupedQuestions[question.type].push(question);
        return groupedQuestions;
      },
      {},
    );

    expect(questionTypes).toEqual(new Set(['count', 'duration', 'drawing', 'streak', 'flags', 'pantomime', 'describe']));
    expect(questionsByType.count?.length).toBeGreaterThan(0);
    expect(questionsByType.drawing?.length).toBeGreaterThan(0);
    expect(questionsByType.duration?.length).toBeGreaterThan(0);
    expect(questionsByType.streak?.length).toBeGreaterThan(0);
    expect(questionsByType.drawing?.every((question) => question.timeLimit >= 60)).toBe(true);
    expect(
      questionsByType.duration?.every(
        (question) => question.text.includes('Sekunden') && question.timeLimit >= 1,
      ),
    ).toBe(true);
    expect(questions.every((question) => !('minBid' in question))).toBe(true);
    expect(
      questionsByType.streak?.every((question) => /Treffer|nacheinander/.test(question.text)),
    ).toBe(true);
  });

  it('does not store per-question minimum bids', () => {
    const questions = getQuestionBank();

    expect(questions.every((question) => !('minBid' in question))).toBe(true);
  });

  it('creates a shuffled copy without dropping or duplicating questions', () => {
    const originalQuestions = getQuestionBank();
    const shuffledQuestions = createQuestionDeck(() => 0);

    expect(shuffledQuestions).not.toBe(originalQuestions);
    expect(shuffledQuestions).not.toEqual(originalQuestions);
    expect(shuffledQuestions.map((question) => question.id).sort()).toEqual(
      originalQuestions.map((question) => question.id).sort(),
    );
  });

  it('returns defensive copies so callers cannot mutate the question bank', () => {
    const firstRead = getQuestionBank();
    const removedQuestion = firstRead.pop();

    expect(removedQuestion).toBeDefined();
    expect(getQuestionBank()).toHaveLength(firstRead.length + 1);
  });

  it('returns defensive question objects so callers cannot mutate future decks', () => {
    const firstQuestion = getQuestionBank()[0];

    firstQuestion.text = 'Manipulierte Frage';

    expect(getQuestionBank()[0].text).not.toBe('Manipulierte Frage');
    expect(createQuestionDeck(() => 0).map((question) => question.text)).not.toContain(
      'Manipulierte Frage',
    );
  });

  it('filters questions by selected categories without mutating the original deck', () => {
    const questions = getQuestionBank();
    const filteredQuestions = filterQuestionsByCategories(questions, ['spiele-kreativitaet']);

    expect(filteredQuestions.length).toBeGreaterThan(0);
    expect(filteredQuestions.every((question) => question.category === 'spiele-kreativitaet')).toBe(
      true,
    );
    expect(questions.some((question) => question.category !== 'spiele-kreativitaet')).toBe(true);
  });

  it('gives each interactive game a chance in an automatic mix and keeps rematches playable', () => {
    let seed = 12017;
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const openings = { describe: 0, flags: 0, pantomime: 0, drawing: 0 };
    for (let i = 0; i < 200; i++) {
      const seen = new Set<string>();
      for (let game = 0; game < 4; game++) {
        const eligible = filterQuestionsForReplay(createQuestionDeck(random), defaultSelectedCategories,
          { minimumQuestionCount: 6, seenQuestionIds: seen });
        const played = mixPartyRounds(eligible, 6, random).slice(0, 6);
        expect(played.slice(0, 4).some(isActivity)).toBe(true);
        for (const q of played) {
          if (game === 0 && isActivity(q)) openings[q.type]++;
          if (!isActivity(q)) expect(seen.has(q.id)).toBe(false);
          seen.add(q.id);
        }
      }
    }
    for (const count of Object.values(openings)) expect(count).toBeGreaterThan(35);
  });

  it.each([6, 8, 10])('balances and reshuffles all modes over %i party rounds', rounds => {
    let seed = 41;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const orders = new Set<string>();
    const previous = new Set<string>();
    const pool = getQuestionBank();
    const seen = pool.filter(q => partyMode(q)).map(q => q.id);
    for (let game = 0; game < 100; game++) {
      const filtered = filterQuestionsForReplay(createQuestionDeck(random), defaultSelectedCategories,
        { seenQuestionIds: seen, minimumQuestionCount: rounds });
      const mixed = mixPartyRounds(filtered, rounds, random, previous);
      const opening = mixed.slice(0, rounds).map(q => partyMode(q) ?? 'question');
      orders.add(opening.join(' '));
      const modes = opening.filter(mode => mode !== 'question');
      expect(modes).toHaveLength(rounds === 6 ? 4 : 5);
      expect(new Set(modes).size).toBe(modes.length);
      expect(modes.some(mode => !previous.has(mode)) || rounds > 6).toBe(true);
      expect(new Set(opening.map((mode, i) => mode === 'question' ? -1 : i % 2))).toHaveLength(3);
      const pattern = opening.map(mode => mode === 'question' ? 'Q' : 'A').join('');
      expect(pattern).not.toMatch(/AAA|QQQ/);
      expect(mixed).toHaveLength(filtered.length);
      expect(new Set(mixed)).toEqual(new Set(filtered));
      expect(mixed.some(q => q.isSpecial)).toBe(false);
      previous.clear();
      modes.forEach(mode => previous.add(mode));
    }
    expect(orders.size).toBeGreaterThan(30);
  });

  it('cycles selected activities without adjacent repeats and preserves question-only decks', () => {
    const pool = getQuestionBank();
    const games = filterQuestionsByCategories(pool, ['flaggen', 'zeichnen', 'umschreiben']);
    const opening = mixPartyRounds(games, 10, () => .8).slice(0, 10);
    expect(opening).toHaveLength(10);
    expect(opening.every((q, i) => q.type !== opening[i - 1]?.type)).toBe(true);
    expect(opening.every(q => games.includes(q))).toBe(true);
    const topics = filterQuestionsByCategories(pool, ['welt-orte']);
    expect(mixPartyRounds(topics, 8)).toEqual(topics);
    expect(mixPartyRounds([], 8)).toEqual([]);
    const limited = mixPartyRounds([...topics, games[0]], 10).slice(0, 10);
    expect(limited.filter(isActivity)).toHaveLength(3);
  });

  it('prefers unseen questions for replay when enough are available', () => {
    const questions: Question[] = [
      {
        id: 'q-seen',
        text: 'Wie viele bekannte Testantworten kann dein Buddy nennen?',
        category: 'medien-popkultur',
        timeLimit: 30,
        type: 'count',
      },
      {
        id: 'q-unseen-a',
        text: 'Wie viele neue Testantworten kann dein Buddy nennen?',
        category: 'medien-popkultur',
        timeLimit: 30,
        type: 'count',
      },
      {
        id: 'q-unseen-b',
        text: 'Wie viele weitere neue Testantworten kann dein Buddy nennen?',
        category: 'medien-popkultur',
        timeLimit: 30,
        type: 'count',
      },
    ];

    expect(
      filterQuestionsForReplay(questions, ['medien-popkultur'], {
        minimumQuestionCount: 2,
        seenQuestionIds: ['q-seen'],
      }).map((question) => question.id),
    ).toEqual(['q-unseen-a', 'q-unseen-b']);
  });

  it('provides fixed curated examples only for enumeration and word questions', () => {
    const questions = getQuestionBank();
    const eligible = questions.filter((question) => question.type === 'count' && question.category !== 'koerperlich');
    const other = questions.filter((question) => !eligible.includes(question));

    expect(eligible).toHaveLength(291);
    expect(eligible.every((question) => typeof question.exampleAnswer === 'string' && question.exampleAnswer.trim().length > 0)).toBe(true);
    expect(other.every((question) => question.exampleAnswer === undefined)).toBe(true);
    expect(eligible.find((question) => question.id === 'q-allgemeinwissen-erfindungen')).toMatchObject({ exampleAnswer: 'Fließband' });
    expect(getQuestionBank().map((question) => question.exampleAnswer)).toEqual(questions.map((question) => question.exampleAnswer));
  });

  it('excludes the displayed example from known finite answer pools', () => {
    const byId = new Map(getQuestionBank().map((question) => [question.id, question]));
    expect(byId.get('q-geographie-stadtstaaten')).toMatchObject({ exampleAnswer: 'Berlin', maxAnswers: 2 });
    expect(byId.get('q-geographie-bundeslaender')).toMatchObject({ exampleAnswer: 'Bayern', maxAnswers: 15 });
    expect(byId.get('q-kreativ-alphabet-rueckwaerts')).toMatchObject({ exampleAnswer: 'Z', maxAnswers: 25 });
    expect(byId.get('q-kreativ-alphabet-rueckwaerts')?.answerRules).toContain('Beginne bei Y');
  });

  it('separates drawing from other games and keeps timed card challenges separate', () => {
    const questions = getQuestionBank();
    const drawing = filterQuestionsByCategories(questions, ['zeichnen']);
    expect(drawing.map((question) => question.id)).toEqual(['q-kreativ-zeichnen-kategorie']);
    expect(drawing.every((question) => question.type === 'drawing' && question.timeLimit === 60)).toBe(true);
    expect(filterQuestionsByCategories(questions, ['spiele-kreativitaet']).every((question) => question.type !== 'drawing')).toBe(true);
    for (const type of ['flags', 'pantomime', 'describe'] as const) {
      expect(questions.filter((question) => question.type === type)).toHaveLength(1);
      expect(questions.find((question) => question.type === type)?.timeLimit).toBe(type === 'flags' ? 30 : 60);
    }
  });

  it('uses points and explicit noncumulative scoring for airports', () => {
    const airport = getQuestionBank().find((question) => question.id === 'q-geographie-flughaefen');
    expect(airport).toMatchObject({ type: 'count', scoring: 'airport' });
    expect(airport?.text).toContain('Punkte');
    expect(airport?.answerRules).toContain('Kürzel UND Stadt');
    expect(airport?.answerRules).toContain('höchstens 2 Punkte');
    expect(airport?.answerRules).toContain('keiner Namensform');
  });

  it('spreads the real catalogue after category and level filters without losing variants', () => {
    const questions = createQuestionDeck(() => 0.35);
    const categories = [...new Set(questions.map((question) => question.category))];

    for (const selectedCategories of [categories, ...categories.map((category) => [category])]) {
      for (const includeSpecialQuestions of [false, true]) {
        const eligible = questions.filter(
          (question) => selectedCategories.includes(question.category) &&
            (includeSpecialQuestions || !question.isSpecial),
        );
        const arranged = filterQuestionsByCategories(questions, selectedCategories, {
          includeSpecialQuestions,
        });
        const familyKey = (question: Question) => question.topicFamily
          ? `family:${question.topicFamily}`
          : `question:${question.id}`;
        const availableFamilies = new Set(eligible.map(familyKey));

        expect(arranged.map((question) => question.id).sort()).toEqual(
          eligible.map((question) => question.id).sort(),
        );
        expect(new Set(arranged.slice(0, availableFamilies.size).map(familyKey))).toEqual(
          availableFamilies,
        );
      }
    }
  });

  it('keeps all name variants but starts with a gender-neutral one', () => {
    const questions = filterQuestionsByCategories(getQuestionBank(), ['woerter-namen']);
    const names = questions.filter((question) => question.topicFamily === 'vornamen');

    expect(names).toHaveLength(22);
    expect(names.filter((question) => question.preferredInFamily)).toHaveLength(8);
    expect(names[0].preferredInFamily).toBe(true);

    const replay = filterQuestionsForReplay(getQuestionBank(), ['woerter-namen'], {
      seenQuestionIds: names.filter((question) => question.preferredInFamily).map((question) => question.id),
      minimumQuestionCount: 10,
    });
    const remainingNames = replay.filter((question) => question.topicFamily === 'vornamen');
    expect(remainingNames).toHaveLength(14);
    expect(remainingNames.every((question) => !question.preferredInFamily)).toBe(true);
  });

  it('rebalances remaining replay variants after seen representatives have been removed', () => {
    const questions: Question[] = [
      { id: 'seen-name', text: 'Name', category: 'woerter-namen', type: 'count', timeLimit: 30, topicFamily: 'names' },
      { id: 'seen-word', text: 'Word', category: 'woerter-namen', type: 'count', timeLimit: 30, topicFamily: 'words' },
      { id: 'name-a', text: 'Name A', category: 'woerter-namen', type: 'count', timeLimit: 30, topicFamily: 'names' },
      { id: 'name-b', text: 'Name B', category: 'woerter-namen', type: 'count', timeLimit: 30, topicFamily: 'names' },
      { id: 'word-a', text: 'Word A', category: 'woerter-namen', type: 'count', timeLimit: 30, topicFamily: 'words' },
      { id: 'standalone', text: 'Other', category: 'woerter-namen', type: 'count', timeLimit: 30 },
    ];
    const replay = filterQuestionsForReplay(questions, ['woerter-namen'], {
      seenQuestionIds: ['seen-name', 'seen-word'],
      minimumQuestionCount: 4,
    });

    expect(replay).toHaveLength(4);
    expect(replay.slice(0, 3).map((question) => question.topicFamily ?? question.id).sort()).toEqual(
      ['names', 'standalone', 'words'],
    );
    expect(replay.some((question) => question.id.startsWith('seen-'))).toBe(false);
  });

  it('keeps question slots on replay when a selected topic runs out before the physical tasks', () => {
    const pool = getQuestionBank();
    const seenQuestionIds = pool.filter(q => q.category === 'spiele-kreativitaet').map(q => q.id);
    const replay = filterQuestionsForReplay(pool, ['spiele-kreativitaet', 'koerperlich'], {
      minimumQuestionCount: 8, seenQuestionIds,
    });
    const rounds = mixPartyRounds(replay, 8).slice(0, 8);
    expect(rounds.filter(q => q.category === 'spiele-kreativitaet')).toHaveLength(6);
    expect(new Set(rounds.map(q => q.id)).size).toBe(8);
  });

  it('uses the last new physical task before recycling others', () => {
    const pool = getQuestionBank();
    const tasks = pool.filter(q => q.category === 'koerperlich');
    const seenQuestionIds = tasks.slice(1).map(q => q.id);
    const replay = filterQuestionsForReplay(pool, ['welt-orte', 'koerperlich'], {
      minimumQuestionCount: 10, seenQuestionIds,
    });
    const rounds = mixPartyRounds(replay, 10).slice(0, 10);
    expect(rounds.find(q => q.category === 'koerperlich')?.id).toBe(tasks[0].id);
    expect(new Set(rounds.map(q => q.id)).size).toBe(10);
  });

  it('puts the last fresh questions before the reserve when the remaining deck is too small', () => {
    const questions: Question[] = [
      {
        id: 'q-seen-a',
        text: 'Wie viele alte Testantworten kann dein Buddy nennen?',
        category: 'medien-popkultur',
        timeLimit: 30,
        type: 'count',
      },
      {
        id: 'q-seen-b',
        text: 'Wie viele weitere alte Testantworten kann dein Buddy nennen?',
        category: 'medien-popkultur',
        timeLimit: 30,
        type: 'count',
      },
      {
        id: 'q-unseen',
        text: 'Wie viele frische Testantworten kann dein Buddy nennen?',
        category: 'medien-popkultur',
        timeLimit: 30,
        type: 'count',
      },
    ];

    expect(
      filterQuestionsForReplay(questions, ['medien-popkultur'], {
        minimumQuestionCount: 2,
        seenQuestionIds: ['q-seen-a', 'q-seen-b'],
      }).map((question) => question.id),
    ).toEqual(['q-unseen', 'q-seen-a', 'q-seen-b']);
  });

  it('finds the next playable question while respecting runtime skipped categories', () => {
    const questions: Question[] = [
      {
        id: 'q-a',
        text: 'Wie viele Testantworten kann dein Buddy nennen?',
        category: 'koerperlich',
        timeLimit: 30,
        type: 'count',
      },
      {
        id: 'q-b',
        text: 'Wie viele andere Testantworten kann dein Buddy nennen?',
        category: 'medien-popkultur',
        timeLimit: 30,
        type: 'count',
      },
    ];

    expect(findNextPlayableQuestionIndex(questions, 0)).toBe(0);
    expect(findNextPlayableQuestionIndex(questions, 0, ['koerperlich'])).toBe(1);
    expect(findNextPlayableQuestionIndex(questions, 2, ['koerperlich'])).toBe(3);
    expect(findNextPlayableQuestionIndex(questions, 0, ['koerperlich', 'medien-popkultur'])).toBe(
      null,
    );
    expect(findNextPlayableQuestionIndex([], 0)).toBe(null);
  });
});
