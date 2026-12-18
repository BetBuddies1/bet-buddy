import type { Phase } from '../appTypes';
import { createReadyChallengeState } from '../game/challengeTiming';
import type { ChallengeState } from '../game/challengeTypes';
import { createBiddingState, endBidTurn, passBid, raiseBid, toggleBidJoker } from '../game/gameLogic';
import { getQuestionBank } from '../game/questionDeck';
import { createInitialTeamDrafts } from '../game/teamSetup';
import type { BiddingState, Player, Question, Team } from '../game/types';

export const scenes = {
  home: 'Startseite',
  setup: 'Einstellungen',
  'drawing-intro': 'Zeichnen · Rundenstart',
  'drawing-food': 'Zeichnen · Essen',
  drawing: 'Zeichnen · direkt',
  'drawing-away': 'Zeichnen · Gegenseite',
  secret: 'Zeichnen · Begriff',
  'sketch-result': 'Zeichnen · Ergebnis',
  timer: 'Timer · 5 Sekunden',
  timeout: 'Zeit abgelaufen',
  tie: 'Unentschieden',
  'tie-four': 'Unentschieden · 4 Teams',
  winner: 'Sieg',
  intro: 'Frage · Tischmodus',
  'intro-rules': 'Frage · Sonderwertung',
  bidding: 'Bieten',
  'bid-counter': 'Bieten · Joker kontern',
  joker: 'Risikojoker · Zeichnen',
  'joker-four': 'Risikojoker · 4 Teams',
  score: 'Rundenwertung',
  flags: 'Flaggen',
  mime: 'Pantomime',
  describe: 'Umschreiben',
  duration: 'Durchhalten',
} as const;
export type Scene = keyof typeof scenes;
export type Scenario = {
  phase: Phase;
  players: Player[];
  teams: Team[];
  round: number;
  deck: Question[];
  bid: BiddingState | null;
  challenge: ChallengeState | null;
  recap?: string;
  drawingCategory?: string;
};

export function sceneFromLocation(): Scene {
  const name = new URLSearchParams(location.search).get('scene');
  return name && Object.hasOwn(scenes, name) ? name as Scene : 'home';
}

export function scenario(scene: Scene): Scenario | undefined {
  if (scene === 'home') return;
  const names = ['Mia', 'Finn', 'Jule', 'Leo'];
  if (scene === 'tie-four' || scene === 'joker-four') names.push('Zoe', 'Oskar', 'Ella', 'Tom');
  const players = names.map((name, i) => ({ id: 'p' + (i + 1), name }));
  const teams = createInitialTeamDrafts(players).map((team, i) => ({
    ...team, name: ['Team Fuchs', 'Team Blitz', 'Team Welle', 'Team Stern'][i], score: 1,
  }));
  const pool = getQuestionBank().filter(q => !q.isSpecial);
  const type = scene.startsWith('drawing') || scene === 'joker' || scene === 'secret' || scene === 'sketch-result' ? 'drawing'
    : scene === 'mime' ? 'pantomime'
    : scene === 'describe' || scene === 'flags' || scene === 'duration' ? scene : 'count';
  const first = pool.find(q => scene === 'intro-rules' ? q.scoring === 'airport'
    : scene === 'bid-counter' || scene === 'intro' ? q.id === 'q-allgemeinwissen-bands'
    : q.type === type && (!q.maxAnswers || q.maxAnswers >= 4))!;
  const deck = [first, ...pool.filter(q => q.id !== first.id)];
  const base = { players, teams, deck, round: 3, challenge: null, bid: null };
  if (scene === 'setup') return { ...base, round: 1, phase: 'setup' };
  if (scene === 'tie-four') {
    return { ...base, round: 8, phase: 'finished', teams: teams.map(team => ({ ...team, score: 2 })) };
  }
  if (scene === 'tie' || scene === 'winner') {
    teams[0].score = scene === 'tie' ? 3 : 4;
    teams[1].score = 6 - teams[0].score;
    return { ...base, round: 6, phase: 'finished' };
  }
  if (scene === 'score') {
    teams[0].score = 2;
    return { ...base, phase: 'roundScore', recap: 'Finn · 5 von 4' };
  }
  // Standard timers face the judging team, while drawing faces the performer.
  const team = ['drawing-away', 'timer', 'timeout', 'duration', 'bid-counter', 'intro-rules'].includes(scene) ? teams[1] : teams[0];
  const other = team === teams[0] ? teams[1] : teams[0];
  let bid = createBiddingState(teams, first, team.id);
  if (scene === 'drawing-intro' || scene === 'drawing-food') {
    return { ...base, round: 1, teams: teams.map(t => ({ ...t, score: 0 })), deck: [first],
      phase: 'roundIntro', bid, drawingCategory: scene === 'drawing-food' ? 'Essen' : 'Tiere' };
  }
  if (scene === 'intro') return { ...base, phase: 'roundIntro', bid };
  if (scene === 'intro-rules') return { ...base, round: 2, phase: 'roundIntro', bid };
  const amount = scene === 'bid-counter' ? 9 : type === 'duration' ? 15 : 4;
  for (let i = 1; i < amount; i++) bid = raiseBid(bid, teams, team.id);
  if (scene === 'bid-counter') bid = toggleBidJoker(bid, first, true, []);
  if (scene === 'joker' || scene === 'joker-four') {
    return { ...base, phase: 'bidding', bid, drawingCategory: type === 'drawing' ? 'Tiere' : undefined };
  }
  bid = endBidTurn(bid, teams, team.id);
  if (scene === 'bidding' || scene === 'bid-counter') return { ...base, phase: 'bidding', bid };
  bid = passBid(bid, teams, other.id);
  const challenge = createReadyChallengeState(first, bid.currentBid, Math.random, 'Tiere');
  if (scene === 'timeout' || scene === 'sketch-result' || scene === 'timer') {
    challenge.count = 3;
    challenge.secondsLeft = scene === 'timer' ? 5 : 0;
    challenge.elapsedMs = (challenge.totalSeconds - challenge.secondsLeft) * 1000;
    challenge.status = scene === 'timer' ? 'ready' : 'review';
  }
  if (scene.startsWith('drawing')) {
    challenge.status = 'running';
    // Keep directly linked canvases playable until the tester starts the clock.
    challenge.startedAtMs = null;
  }
  return { ...base, phase: 'challenge', bid, challenge };
}
