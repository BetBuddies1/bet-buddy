export type Player = {
  id: string;
  name: string;
};

export type Team = {
  id: string;
  name: string;
  playerIds: string[];
  score: number;
};

export type CategoryId =
  | 'medien-popkultur'
  | 'woerter-namen'
  | 'essen-trinken'
  | 'welt-orte'
  | 'natur-wissen'
  | 'sport-freizeit'
  | 'beruf-gesellschaft'
  | 'zuhause-alltag'
  | 'marken-technik'
  | 'geschichte-kultur'
  | 'spiele-kreativitaet'
  | 'flaggen'
  | 'umschreiben'
  | 'pantomime'
  | 'zeichnen'
  | 'koerperlich';

export type Question = {
  id: string;
  text: string;
  category: CategoryId;
  timeLimit: number;
  type: 'count' | 'duration' | 'drawing' | 'streak' | 'flags' | 'pantomime' | 'describe';
  /** One fixed answer shown before bidding; it and its synonyms do not score. */
  exampleAnswer?: string;
  answerRules?: string;
  scoring?: 'airport';
  /** Achievable count after excluding the example, when the pool is finite. */
  maxAnswers?: number;
  isSpecial?: boolean;
  drawingPrompt?: 'category';
  /** Related variants are spread across the deck instead of drawn consecutively. */
  topicFamily?: string;
  /** Prefer this variant when its family first appears; retain all other variants. */
  preferredInFamily?: boolean;
};

// The joker belongs to the current high bid, never to the next bidder.
export type BiddingState = { withJoker?: boolean } & (
  | {
      status: 'bidding';
      activeTeamId: string;
      currentBid: number;
      highestBidTeamId: string | null;
      passedTeamIds: string[];
    }
  | {
      status: 'challenge';
      activeTeamId: null;
      challengeTeamId: string;
      currentBid: number;
      highestBidTeamId: string;
      passedTeamIds: string[];
    }
);

export type ValidationResult = { ok: true } | { ok: false; error: string };
