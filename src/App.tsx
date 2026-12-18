import { useEffect, useMemo, useRef, useState } from 'react';
import type { DevSession } from './dev/DevGame';
import {
  canEndBidTurn,
  canPassBid,
  createBiddingState,
  endBidTurn,
  passBid,
  raiseBid,
  resolveChallenge,
  supportsJoker,
  toggleBidJoker,
  validateManualTeams,
} from './game/gameLogic';
import type { BiddingState, CategoryId, Player, Question, Team } from './game/types';
import {
  createQuestionDeck,
  filterQuestionsForReplay,
  findNextPlayableQuestionIndex,
} from './game/questionDeck';
import { validatePlayerName } from './security/validatePlayerName';
import { validateTeamName } from './security/validateTeamName';
import { createGameAudioController, type GameAudioController } from './audio/gameAudio';
import { isGamePhase, requiresGameExitConfirmation, type Phase } from './appTypes';
import { AppHeader } from './components/AppHeader';
import { BiddingScreen } from './components/BiddingScreen';
import { ChallengeScreen } from './components/ChallengeScreen';
import { DrawingChallenge } from './components/DrawingChallenge';
import { CardChallenge } from './components/CardChallenge';
import { FinishedScreen } from './components/FinishedScreen';
import { RulesScreen } from './components/RulesScreen';
import { RoundIntroScreen } from './components/RoundIntroScreen';
import { RoundScoreScreen } from './components/RoundScoreScreen';
import { SetupScreen } from './components/SetupScreen';
import { TeamsScreen } from './components/TeamsScreen';
import { WelcomeScreen } from './components/WelcomeScreen';
import { activityOptions, defaultSelectedCategories, topicOptions } from './game/categories';
import type { ChallengeState } from './game/challengeTypes';
import {
  createReadyChallengeState,
  drawDrawingCategory,
  getCurrentChallengeTiming,
  pauseChallengeForCheck,
  resumeChallengeAfterCheck,
} from './game/challengeTiming';
import { getDrawingPromptCount } from './game/drawingPrompts';
import { getChallengeCardCount, isCardChallenge as usesCards } from './game/challengeCards';
import {
  formatPointResult,
  type TeamRoundRole,
} from './game/formatters';
import { getDuplicatePlayerNameWarning } from './game/playerNames';
import { getTeamRoundRole } from './game/roundRoles';
import { mixPartyRounds, partyMode } from './game/questionOrdering';
import type { SetupStep, TeamDraft } from './game/setupTypes';
import {
  createInitialTeamDrafts,
  createTeamDraftsFromTeams,
  getReusableTeamDrafts,
} from './game/teamSetup';

type AppProps = {
  createDeck?: () => Question[];
  session?: DevSession;
};

const activeGameExitMessage =
  'Das laufende Spiel geht verloren. Wirklich zur Startseite zurückkehren?';

const fallbackQuestion: Question = {
  id: 'fallback-empty-question',
  text: 'Keine Frage verfügbar.',
  category: 'welt-orte',
  timeLimit: 30,
  type: 'count',
};

export default function App({ createDeck = createQuestionDeck, session }: AppProps) {
  const initial = __BB_DEV__ ? session?.initial : undefined;
  const paused = __BB_DEV__ && !!session?.paused;
  const [phase, setPhase] = useState<Phase>(initial?.phase ?? 'welcome');
  const [setupStep, setSetupStep] = useState<SetupStep>(initial?.phase === 'setup' ? 'rules' : 'players');
  const [playerCount, setPlayerCount] = useState<number | null>(initial?.players.length ?? null);
  const [roundCount, setRoundCount] = useState(8);
  const [selectedCategories, setSelectedCategories] = useState<CategoryId[]>(
    defaultSelectedCategories,
  );
  const playedModes = useRef(new Set<string>());
  const [cardHistory, setCardHistory] = useState<Partial<Record<Question['type'], string[]>>>({});
  const recentDrawingCategories = useRef<string[]>([]);
  const [includeSpecialQuestions, setIncludeSpecialQuestions] = useState(false);
  const [playerNames, setPlayerNames] = useState<string[]>(() => initial?.players.map(player => player.name) ?? []);
  const [players, setPlayers] = useState<Player[]>(initial?.players ?? []);
  const [teamDrafts, setTeamDrafts] = useState<TeamDraft[]>(() => initial ? createTeamDraftsFromTeams(initial.teams) : []);
  const [teams, setTeams] = useState<Team[]>(initial?.teams ?? []);
  const [biddingState, setBiddingState] = useState<BiddingState | null>(initial?.bid ?? null);
  const [challengeState, setChallengeState] = useState<ChallengeState | null>(initial?.challenge ?? null);
  const [roundIndex, setRoundIndex] = useState((initial?.round ?? 1) - 1);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [roundDrawingCategory, setRoundDrawingCategory] = useState<string | undefined>(initial?.drawingCategory ?? initial?.challenge?.drawingCategory);
  const [questionDeck, setQuestionDeck] = useState<Question[]>(() => initial?.deck ?? createDeck());
  const [soundsEnabled, setSoundsEnabled] = useState(!initial);
  const [message, setMessage] = useState<string | null>(initial?.phase === 'roundScore' ? formatPointResult(initial.teams, ['t1'], initial.teams[0].name, true) : null);
  const [recentPointTeamIds, setRecentPointTeamIds] = useState<string[]>(initial?.phase === 'roundScore' ? ['t1'] : []);
  const [seenQuestionIds, setSeenQuestionIds] = useState<Set<string>>(() => new Set());
  const [spentJokers, setSpentJokers] = useState<string[]>([]);
  const [jokerEnabled, setJokerEnabled] = useState(true);
  const [lastRoundPoints, setLastRoundPoints] = useState(1);
  const jokerInGame = jokerEnabled && selectedCategories.some(category => category !== 'koerperlich');
  const [recap, setRecap] = useState<string | null>(initial?.recap ?? null);
  const gameAudioRef = useRef<GameAudioController | null>(null);

  if (gameAudioRef.current === null) {
    gameAudioRef.current = createGameAudioController();
  }

  const gameAudio = gameAudioRef.current;

  const countdownBeat = soundsEnabled ? () => gameAudio.playSound('bid') : undefined;
  const activeQuestion =
    questionDeck.length > 0
      ? questionDeck[questionIndex % questionDeck.length]
      : fallbackQuestion;
  const currentRound = roundIndex + 1;
  const teamById = useMemo(
    () => new Map(teams.map((team) => [team.id, team])),
    [teams],
  );
  const playerById = useMemo(
    () => new Map(players.map((player) => [player.id, player])),
    [players],
  );
  const teamRoundRoles = useMemo(
    () =>
      new Map(
        teams
          .map((team) => [team.id, getTeamRoundRole(team, playerById, roundIndex)] as const)
          .filter((entry): entry is readonly [string, TeamRoundRole] => entry[1] !== undefined),
      ),
    [playerById, roundIndex, teams],
  );
  const usesTableMode = teams.length === 2;
  const usesMirroredRoundIntro = usesTableMode && activeQuestion.category !== 'koerperlich';
  const isActiveGamePhase = isGamePhase(phase);
  const shouldConfirmGameExit = requiresGameExitConfirmation(phase);
  const challengeWasSuccessful =
    biddingState?.status === 'challenge' && challengeState !== null
      ? challengeState.count >= biddingState.currentBid
      : false;
  const activeTeamCanEndBidTurn =
    biddingState?.status === 'bidding'
      ? canEndBidTurn(biddingState, biddingState.activeTeamId)
      : false;
  const activeTeamCanPassBid =
    biddingState?.status === 'bidding' ? canPassBid(biddingState, biddingState.activeTeamId) : false;
  const isCardChallenge = usesCards(activeQuestion);
  const quietRound = activeQuestion.type === 'pantomime' || activeQuestion.type === 'describe';
  const supportsAnswerChecking = activeQuestion.type === 'drawing' || activeQuestion.type === 'flags';
  const usesTableChallenge = phase === 'challenge' && (isCardChallenge || activeQuestion.type === 'drawing');
  const isTableChallengePlaying = usesTableChallenge && (challengeState?.status === 'running' || challengeState?.status === 'checking');
  const maximumBid = activeQuestion.type === 'drawing'
    ? getDrawingPromptCount(activeQuestion, roundDrawingCategory)
    : isCardChallenge ? getChallengeCardCount(activeQuestion) : activeQuestion.maxAnswers;
  const activeTeamCanRaiseBid = biddingState?.status === 'bidding' &&
    (maximumBid === undefined || biddingState.currentBid < maximumBid);
  const challengeTeam =
    biddingState?.status === 'challenge'
      ? teamById.get(biddingState.challengeTeamId)
      : undefined;
  const challengeTeamRole =
    biddingState?.status === 'challenge'
      ? teamRoundRoles.get(biddingState.challengeTeamId)
      : undefined;
  const nextQuestionIndex = findNextPlayableQuestionIndex(questionDeck, questionIndex + 1);
  const roundStartingTeam = teams.length > 0 ? teams[roundIndex % teams.length] : undefined;
  const canSkipCurrentQuestion =
    phase === 'roundIntro' &&
    nextQuestionIndex !== null &&
    questionDeck.length > 0 &&
    nextQuestionIndex % questionDeck.length !== questionIndex % questionDeck.length;
  // The last team to pass already has the phone. Only two-team games rotate the display.
  const judgeId = biddingState?.status === 'challenge' ? biddingState.passedTeamIds.at(-1) : undefined;
  const judgingTeam = judgeId ? teamById.get(judgeId) : undefined;
  const challengeFacingTeam = usesTableMode ? judgingTeam : undefined;
  const riskJoker = biddingState?.withJoker && challengeTeam
    ? <strong className="risk-badge">{challengeState?.status !== 'review' ? 'Risikojoker · 2 Punkte'
      : challengeWasSuccessful ? 'Joker · +2 für ' + challengeTeam.name
      : challengeFacingTeam ? 'Joker · +2 für ' + challengeFacingTeam.name : 'Joker · je +2 für alle anderen'}</strong>
    : null;
  const challengeFacingClass =
    challengeFacingTeam?.id === teams[1]?.id
      ? 'faces-opponent'
      : challengeFacingTeam?.id === teams[0]?.id
        ? 'faces-home'
        : '';
  const duplicatePlayerNameWarning =
    phase === 'setup' && setupStep === 'players'
      ? getDuplicatePlayerNameWarning(playerNames)
      : null;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [phase, setupStep]);

  useEffect(() => {
    if (!shouldConfirmGameExit || initial) {
      return undefined;
    }

    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', warnBeforeUnload);

    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [shouldConfirmGameExit, initial]);

  useEffect(() => {
    if (phase !== 'roundIntro' || questionDeck.length === 0) {
      return;
    }

    const visibleQuestionId = activeQuestion.id;

    setSeenQuestionIds((currentSeenQuestionIds) => {
      if (currentSeenQuestionIds.has(visibleQuestionId)) {
        return currentSeenQuestionIds;
      }

      return new Set(currentSeenQuestionIds).add(visibleQuestionId);
    });
  }, [activeQuestion.id, phase, questionDeck.length]);

  useEffect(() => {
    if (paused || challengeState?.status !== 'running' || challengeState.startedAtMs === null) {
      gameAudio.stopLoop();
      return undefined;
    }

    const timer = window.setInterval(() => {
      setChallengeState((currentChallengeState) => {
        if (currentChallengeState?.status !== 'running') {
          return currentChallengeState;
        }

        const timing = getCurrentChallengeTiming(currentChallengeState);

        if (activeQuestion.type === 'duration') {
          const nextCount = timing.elapsedSeconds;

          if (timing.secondsLeft <= 0) {
            return {
              ...currentChallengeState,
              count: nextCount,
              secondsLeft: 0,
              status: 'review',
            };
          }

          return {
            ...currentChallengeState,
            count: nextCount,
            secondsLeft: timing.secondsLeft,
          };
        }

        if (timing.secondsLeft <= 0) {
          return {
            ...currentChallengeState,
            secondsLeft: 0,
            status: 'review',
          };
        }

        return {
          ...currentChallengeState,
          secondsLeft: timing.secondsLeft,
        };
      });
    }, 250);

    return () => window.clearInterval(timer);
  }, [activeQuestion.type, challengeState?.status, challengeState?.startedAtMs, gameAudio, paused]);

  useEffect(
    () => () => {
      gameAudio.stopAll();
    },
    [gameAudio],
  );

  useEffect(() => {
    if (paused || !soundsEnabled) {
      gameAudio.stopAll();
      return;
    }

    if (quietRound) {
      gameAudio.stopLoop();
      return;
    }

    if (challengeState?.status === 'running' && challengeState.startedAtMs !== null && !gameAudio.isLoopRunning()) {
      gameAudio.startLoop(challengeState.secondsLeft);
    }
  }, [quietRound, challengeState?.secondsLeft, challengeState?.status, challengeState?.startedAtMs, gameAudio, soundsEnabled, paused]);

  function choosePlayerCount(count: number) {
    setPlayerCount(count);
    setPlayerNames(Array.from({ length: count }, (_, index) => playerNames[index] ?? ''));
    setMessage(null);
  }

  function chooseRoundCount(count: number) {
    setRoundCount(count);
    setMessage(null);
  }

  function toggleCategory(categoryId: CategoryId) {
    setSelectedCategories((currentCategories) => {
      if (currentCategories.includes(categoryId)) {
        if (currentCategories.length === 1) {
          setMessage('Mindestens eine Kategorie muss aktiv bleiben.');
          return currentCategories;
        }

        setMessage(null);
        return currentCategories.filter((currentCategoryId) => currentCategoryId !== categoryId);
      }

      setMessage(null);
      return [...currentCategories, categoryId];
    });
  }

  function chooseQuestionLevel(shouldIncludeSpecialQuestions: boolean) {
    setIncludeSpecialQuestions(shouldIncludeSpecialQuestions);
    setMessage(null);
  }

  function updatePlayerName(index: number, value: string) {
    setPlayerNames((currentNames) =>
      currentNames.map((currentName, currentIndex) =>
        currentIndex === index ? value : currentName,
      ),
    );
  }

  function openSetupScreen() {
    setSetupStep('players');
    setPhase('setup');
    setMessage(null);
  }

  function validateCurrentPlayers() {
    if (playerCount === null) {
      setMessage('Bitte wählt zuerst eine Spieleranzahl.');
      return null;
    }

    const validatedPlayers: Player[] = [];

    for (let index = 0; index < playerCount; index += 1) {
      const validation = validatePlayerName(playerNames[index] ?? '');

      if (!validation.ok) {
        setMessage(`Spieler ${index + 1}: ${validation.error}`);
        return null;
      }

      validatedPlayers.push({
        id: `p${index + 1}`,
        name: validation.value,
      });
    }

    return validatedPlayers;
  }

  function continueToRules() {
    const validatedPlayers = validateCurrentPlayers();

    if (validatedPlayers === null) {
      return;
    }

    setPlayers(validatedPlayers);
    setSetupStep('rules');
    setMessage(null);
  }

  function prepareTeams() {
    const validatedPlayers = validateCurrentPlayers();

    if (validatedPlayers === null) {
      return;
    }

    setPlayers(validatedPlayers);
    setTeamDrafts(getReusableTeamDrafts(validatedPlayers, teamDrafts));
    setPhase('teams');
    setMessage(null);
  }

  function updateTeamName(index: number, value: string) {
    setTeamDrafts((currentDrafts) =>
      currentDrafts.map((draft, currentIndex) =>
        currentIndex === index ? { ...draft, name: value } : draft,
      ),
    );
  }

  function updateTeamPlayer(index: number, playerSlot: number, playerId: string) {
    setTeamDrafts((currentDrafts) =>
      currentDrafts.map((draft, currentIndex) => ({
        ...draft,
        playerIds: draft.playerIds.map((currentPlayerId, currentPlayerSlot) => {
          const isTargetSlot = currentIndex === index && currentPlayerSlot === playerSlot;
          const previousPlayerId = currentDrafts[index]?.playerIds[playerSlot];

          if (isTargetSlot) {
            return playerId;
          }

          if (currentPlayerId === playerId) {
            return previousPlayerId ?? currentPlayerId;
          }

          return currentPlayerId;
        }),
      })),
    );
  }

  function createNextQuestionDeck() {
    const eligible = filterQuestionsForReplay(createDeck(), selectedCategories, {
      includeSpecialQuestions,
      minimumQuestionCount: roundCount,
      seenQuestionIds,
    });
    return mixPartyRounds(eligible, roundCount, Math.random, playedModes.current);
  }

  function prepareRoundQuestion(question: Question) {
    if (question.type !== 'drawing' || question.drawingPrompt !== 'category') {
      setRoundDrawingCategory(question.type === 'drawing' ? 'Markenlogos' : undefined);
      return;
    }
    const topic = drawDrawingCategory(Math.random, recentDrawingCategories.current);
    recentDrawingCategories.current = [topic, ...recentDrawingCategories.current.filter(name => name !== topic)];
    setRoundDrawingCategory(topic);
  }

  function startGame() {
    const nextQuestionDeck = createNextQuestionDeck();
    const nextTeams: Team[] = [];

    for (const [index, draft] of teamDrafts.entries()) {
      const fallbackName = `Team ${index + 1}`;
      const teamNameValidation = validateTeamName(draft.name, fallbackName);

      if (!teamNameValidation.ok) {
        setMessage(`${fallbackName}: ${teamNameValidation.error}`);
        return;
      }

      nextTeams.push({
        id: draft.id,
        name: teamNameValidation.value,
        playerIds: draft.playerIds,
        score: 0,
      });
    }
    const validation = validateManualTeams(players, nextTeams);

    if (!validation.ok) {
      setMessage(validation.error);
      return;
    }

    if (nextQuestionDeck.length === 0) {
      setMessage('Für die aktive Kategorieauswahl sind keine Fragen verfügbar.');
      return;
    }

    setTeams(nextTeams);
    playedModes.current.clear();
    setSpentJokers([]);
    prepareRoundQuestion(nextQuestionDeck[0]);
    setQuestionDeck(nextQuestionDeck);
    setRoundIndex(0);
    setQuestionIndex(0);
    setBiddingState(createBiddingState(nextTeams, nextQuestionDeck[0], nextTeams[0].id));
    setChallengeState(null);
    setRecentPointTeamIds([]);
    setPhase('roundIntro');
    setMessage(null);
  }

  function startBiddingRound() {
    if (biddingState?.status !== 'bidding') {
      return;
    }

    setPhase('bidding');
    setMessage(null);
  }

  function handleRaiseBid() {
    if (biddingState?.status !== 'bidding' || !activeTeamCanRaiseBid) {
      return;
    }

    setBiddingState(raiseBid(biddingState, teams, biddingState.activeTeamId));
    if (soundsEnabled) {
      gameAudio.playSound('bid');
    }
    setMessage(null);
  }

  function handleEndBidTurn() {
    if (biddingState?.status !== 'bidding') {
      return;
    }

    if (!canEndBidTurn(biddingState, biddingState.activeTeamId)) {
      setMessage('Erhöht zuerst den Einsatz oder passt.');
      return;
    }

    setBiddingState(endBidTurn(biddingState, teams, biddingState.activeTeamId));
    setMessage(null);
  }

  function handlePassBid() {
    if (biddingState?.status !== 'bidding') {
      return;
    }

    if (!canPassBid(biddingState, biddingState.activeTeamId)) {
      setMessage('Das Team mit dem höchsten Einsatz muss weitergeben oder liefern.');
      return;
    }

    const nextBiddingState = passBid(biddingState, teams, biddingState.activeTeamId);

    setBiddingState(nextBiddingState);
    setChallengeState(
      nextBiddingState.status === 'challenge'
        ? createReadyChallengeState(activeQuestion, nextBiddingState.currentBid, Math.random, roundDrawingCategory)
        : null,
    );
    setPhase(nextBiddingState.status === 'challenge' ? 'challenge' : 'bidding');
    setMessage(null);
  }

  function changeTracker(amount: number) {
    setChallengeState((current) => {
      if (current === null || (current.status === 'ready' && activeQuestion.type !== 'streak')) return current;
      if (current.status === 'running' && getCurrentChallengeTiming(current).secondsLeft === 0) {
        return { ...current, secondsLeft: 0, status: 'review' };
      }
      return { ...current, count: Math.min(maximumBid ?? Infinity, Math.max(0, current.count + amount)) };
    });
  }

  function increaseTracker() {
    changeTracker(1);
  }

  function increaseDoubleTracker() {
    changeTracker(2);
  }

  function decreaseTracker() {
    changeTracker(-1);
  }

  function startChallengeTimer() {
    if (challengeState?.status !== 'ready') {
      return;
    }

    if (soundsEnabled && !quietRound) {
      gameAudio.startLoop(challengeState.secondsLeft);
    }
    setChallengeState({ ...challengeState, startedAtMs: Date.now(), status: 'running' });
  }

  function returnToQuestionAfterMediaError() {
    if (challengeState?.status !== 'ready' || !isCardChallenge || !roundStartingTeam) return;
    gameAudio.stopAll();
    setChallengeState(null);
    setBiddingState(createBiddingState(teams, activeQuestion, roundStartingTeam.id));
    setPhase('roundIntro');
    setMessage('Challenge nicht gestartet. Versucht es erneut oder überspringt die Frage. Es wurden keine Punkte vergeben.');
  }

  function pauseForAnswerCheck() {
    if (!supportsAnswerChecking) return;
    const now = Date.now();
    gameAudio.stopLoop(0);
    setChallengeState((current) => current === null ? current : pauseChallengeForCheck(current, now));
  }

  function resumeAfterAnswerCheck() {
    if (!supportsAnswerChecking) return;
    const now = Date.now();
    setChallengeState((current) => current === null ? current : resumeChallengeAfterCheck(current, now));
  }

  function reviewChallengeResult() {
    setChallengeState((currentChallengeState) =>
      currentChallengeState === null ||
      (currentChallengeState.status === 'ready' && activeQuestion.type !== 'streak' && activeQuestion.type !== 'drawing' && !isCardChallenge)
        ? currentChallengeState
        : { ...currentChallengeState, status: 'review' },
    );
  }

  function stopDurationChallenge() {
    setChallengeState((currentChallengeState) => {
      if (currentChallengeState?.status !== 'running') {
        return currentChallengeState;
      }

      const timing = getCurrentChallengeTiming(currentChallengeState);

      return {
        ...currentChallengeState,
        count: timing.elapsedSeconds,
        secondsLeft: timing.secondsLeft,
        status: 'review',
      };
    });
  }

  function confirmCardResult(seen: string[]) {
    setCardHistory(previous => {
      const earlier = previous[activeQuestion.type] ?? [];
      return { ...previous, [activeQuestion.type]: [...earlier.filter(id => !seen.includes(id)), ...seen] };
    });
    confirmChallengeResult();
  }

  function confirmChallengeResult() {
    if (biddingState?.status !== 'challenge' || challengeState?.status !== 'review') {
      return;
    }

    const wasSuccessful = challengeState.count >= biddingState.currentBid;
    const challengeTeamName =
      teamById.get(biddingState.challengeTeamId)?.name ?? 'Das aktive Team';
    const roundPoints = biddingState.withJoker ? 2 : 1;
    setLastRoundPoints(roundPoints);
    if (biddingState.withJoker) setSpentJokers(ids => [...ids, biddingState.challengeTeamId]);
    const mode = partyMode(activeQuestion);
    if (mode) playedModes.current.add(mode);
    const countedValue = challengeState.count;
    const performer = challengeTeamRole?.challengePlayer.name ?? challengeTeamName;
    const unit = activeQuestion.type === 'duration' ? ' Sekunden' : '';
    setRecap(`${performer} · ${countedValue} von ${biddingState.currentBid}${unit}`);
    const winnerIds = resolveChallenge(
      teams,
      biddingState.challengeTeamId,
      countedValue,
      biddingState.currentBid,
    );
    const nextTeams = teams.map((team) =>
      winnerIds.includes(team.id) ? { ...team, score: team.score + roundPoints } : team,
    );

    if (soundsEnabled) {
      gameAudio.playSound(wasSuccessful ? 'challengeSuccess' : 'challengeFail');
    }
    setTeams(nextTeams);
    setRecentPointTeamIds(winnerIds);
    setBiddingState(null);
    setChallengeState(null);

    setPhase(currentRound >= roundCount ? 'finished' : 'roundScore');

    setMessage(formatPointResult(teams, winnerIds, challengeTeamName, wasSuccessful, roundPoints));
  }

  function startNextRound() {
    if (teams.length === 0) {
      return;
    }

    const nextRoundIndex = roundIndex + 1;
    const nextPlayableQuestionIndex =
      findNextPlayableQuestionIndex(questionDeck, questionIndex + 1) ?? questionIndex + 1;
    const firstTeam = teams[nextRoundIndex % teams.length];

    setRoundIndex(nextRoundIndex);
    prepareRoundQuestion(questionDeck[nextPlayableQuestionIndex % questionDeck.length]);
    setQuestionIndex(nextPlayableQuestionIndex);
    setChallengeState(null);
    setRecentPointTeamIds([]);
    setBiddingState(
      createBiddingState(
        teams,
        questionDeck[nextPlayableQuestionIndex % questionDeck.length],
        firstTeam.id,
      ),
    );
    setPhase('roundIntro');
    setMessage(null);
  }

  function replayGame() {
    if (teams.length === 0) {
      return;
    }

    const nextQuestionDeck = createNextQuestionDeck();

    if (nextQuestionDeck.length === 0) {
      setMessage('Für die aktive Kategorieauswahl sind keine Fragen verfügbar.');
      return;
    }

    const resetTeams = teams.map((team) => ({ ...team, score: 0 }));

    setTeams(resetTeams);
    playedModes.current.clear();
    setSpentJokers([]);
    prepareRoundQuestion(nextQuestionDeck[0]);
    setQuestionDeck(nextQuestionDeck);
    setRoundIndex(0);
    setQuestionIndex(0);
    setChallengeState(null);
    setRecentPointTeamIds([]);
    setBiddingState(createBiddingState(resetTeams, nextQuestionDeck[0], resetTeams[0].id));
    setPhase('roundIntro');
    setMessage(null);
  }

  function editReplaySettings() {
    if (players.length === 0) {
      return;
    }

    setTeamDrafts(createTeamDraftsFromTeams(teams));
    setSetupStep('rules');
    setPhase('setup');
    setBiddingState(null);
    setChallengeState(null);
    setRecentPointTeamIds([]);
    setMessage(null);
  }

  function skipCurrentQuestion() {
    if (phase !== 'roundIntro') {
      return;
    }

    if (roundStartingTeam === undefined) {
      return;
    }

    const nextPlayableQuestionIndex = findNextPlayableQuestionIndex(questionDeck, questionIndex + 1);

    if (
      nextPlayableQuestionIndex === null ||
      nextPlayableQuestionIndex % questionDeck.length === questionIndex % questionDeck.length
    ) {
      setMessage('Keine weitere passende Frage verfügbar.');
      return;
    }

    moveToQuestionInCurrentRound(nextPlayableQuestionIndex, 'Frage übersprungen.');
  }

  function moveToQuestionInCurrentRound(nextPlayableQuestionIndex: number, nextMessage: string) {
    if (teams.length === 0) {
      return;
    }

    const firstTeam = teams[roundIndex % teams.length];

    prepareRoundQuestion(questionDeck[nextPlayableQuestionIndex % questionDeck.length]);
    setQuestionIndex(nextPlayableQuestionIndex);
    setChallengeState(null);
    setRecentPointTeamIds([]);
    setBiddingState(
      createBiddingState(
        teams,
        questionDeck[nextPlayableQuestionIndex % questionDeck.length],
        firstTeam.id,
      ),
    );
    setPhase('roundIntro');
    setMessage(nextMessage);
  }

  function toggleSounds() {
    setSoundsEnabled((currentSoundsEnabled) => {
      if (currentSoundsEnabled) {
        gameAudio.stopAll();
      }

      return !currentSoundsEnabled;
    });
  }

  function resetGame() {
    if (shouldConfirmGameExit && !window.confirm(activeGameExitMessage)) {
      return;
    }

    setPhase('welcome');
    setSetupStep('players');
    setPlayerCount(null);
    setRoundCount(8);
    setJokerEnabled(true);
    setCardHistory({});
    recentDrawingCategories.current = [];
    playedModes.current.clear();
    setSpentJokers([]);
    setSelectedCategories(defaultSelectedCategories);
    setPlayerNames([]);
    setPlayers([]);
    setTeamDrafts([]);
    setTeams([]);
    setBiddingState(null);
    setChallengeState(null);
    setRoundIndex(0);
    setQuestionIndex(0);
    setQuestionDeck(createDeck());
    setRoundDrawingCategory(undefined);
    setRecentPointTeamIds([]);
    setMessage(null);
  }

  return (
    <>
    {__BB_DEV__ && session && session.render({
      phase, round: currentRound, question: activeQuestion, biddingState, challengeState,
      setClock(running) {
        const now = Date.now();
        setChallengeState(current => {
          if (current?.status !== 'running') return current;
          if (running) return { ...current, startedAtMs: now };
          const frozen = pauseChallengeForCheck(current, now);
          return frozen.status === 'checking' ? { ...frozen, status: 'running' } : frozen;
        });
      },
    })}
    <main inert={paused || undefined} className={`app-shell ${phase === 'challenge' && activeQuestion.type === 'drawing' ? 'drawing-active' : ''} ${usesTableChallenge ? 'table-challenge-active' : ''} ${isTableChallengePlaying ? 'table-challenge-playing' : ''}`}>
      <div className="ambient-shapes" aria-hidden="true">
        <span className="shape shape-ribbon" />
        <span className="shape shape-pill" />
        <span className="shape shape-tile" />
        <span className="shape shape-spark" />
      </div>
      <AppHeader
        currentRound={currentRound}
        isGamePhase={isActiveGamePhase}
        onResetGame={resetGame}
        onToggleSounds={toggleSounds}
        phase={phase}
        roundCount={roundCount}
        soundsEnabled={soundsEnabled}
        teams={teams}
      />

      {phase === 'welcome' ? (
        <WelcomeScreen
          onOpenRules={() => setPhase('rules')}
          onOpenSetup={openSetupScreen}
          onToggleSounds={toggleSounds}
          soundsEnabled={soundsEnabled}
        />
      ) : null}

      {phase === 'rules' ? (
        <RulesScreen onBackHome={() => setPhase('welcome')} onOpenSetup={openSetupScreen} />
      ) : null}

      {phase === 'setup' ? (
        <SetupScreen
          jokerEnabled={jokerEnabled}
          onToggleJoker={() => setJokerEnabled(enabled => !enabled)}
          duplicatePlayerNameWarning={duplicatePlayerNameWarning}
          onBackToPlayers={() => setSetupStep('players')}
          onChoosePlayerCount={choosePlayerCount}
          onChooseRoundCount={chooseRoundCount}
          onChooseQuestionLevel={chooseQuestionLevel}
          onContinueToRules={continueToRules}
          onPrepareTeams={prepareTeams}
          onSelectGroup={(group, enabled) => {
            const ids = (group === 'topics' ? topicOptions : activityOptions).map(option => option.id);
            const other = selectedCategories.filter(id => !ids.includes(id));
            if (enabled || other.length) setSelectedCategories(enabled ? [...other, ...ids] : other);
            setMessage(null);
          }}
          onToggleCategory={toggleCategory}
          onUpdatePlayerName={updatePlayerName}
          playerCount={playerCount}
          playerNames={playerNames}
          roundCount={roundCount}
          includeSpecialQuestions={includeSpecialQuestions}
          selectedCategories={selectedCategories}
          setupStep={setupStep}
        />
      ) : null}

      {phase === 'teams' ? (
        <TeamsScreen
          onBackToRules={() => {
            setSetupStep('rules');
            setPhase('setup');
          }}
          onStartGame={startGame}
          onUpdateTeamName={updateTeamName}
          onUpdateTeamPlayer={updateTeamPlayer}
          players={players}
          teamDrafts={teamDrafts}
        />
      ) : null}

      {phase === 'roundIntro' ? (
        <RoundIntroScreen
          canSkipCurrentQuestion={canSkipCurrentQuestion}
          currentRound={currentRound}
          drawingCategory={roundDrawingCategory}
          onSkipCurrentQuestion={skipCurrentQuestion}
          onStartBiddingRound={startBiddingRound}
          question={activeQuestion}
          roundCount={roundCount}
          roundStartingTeam={roundStartingTeam}
          usesMirroredRoundIntro={usesMirroredRoundIntro}
        />
      ) : null}

      {phase === 'bidding' && biddingState?.status === 'bidding' ? (
        <BiddingScreen
          jokerAvailable={jokerInGame && supportsJoker(activeQuestion)
            ? !spentJokers.includes(biddingState.activeTeamId) : undefined}
          onToggleJoker={() => setBiddingState(state => state && toggleBidJoker(state, activeQuestion, jokerInGame, spentJokers))}
          activeTeamCanEndBidTurn={activeTeamCanEndBidTurn}
          activeTeamCanPassBid={activeTeamCanPassBid}
          activeTeamCanRaiseBid={activeTeamCanRaiseBid}
          biddingState={biddingState}
          drawingCategory={roundDrawingCategory}
          maximumBid={maximumBid}
          onEndBidTurn={handleEndBidTurn}
          onPassBid={handlePassBid}
          onRaiseBid={handleRaiseBid}
          question={activeQuestion}
          teamById={teamById}
          teamRoundRoles={teamRoundRoles}
          teams={teams}
          usesTableMode={usesTableMode}
        />
      ) : null}

      {phase === 'challenge' && biddingState?.status === 'challenge' ? (
        activeQuestion.type === 'drawing' && challengeState !== null ? (
          <DrawingChallenge
            history={cardHistory.drawing}
            riskJoker={riskJoker}
            paused={paused}
            onPauseForRead={pauseForAnswerCheck}
            onResumeAfterRead={resumeAfterAnswerCheck}
            onCountdownBeat={countdownBeat}
            key={`${roundIndex}:${activeQuestion.id}`}
            question={activeQuestion}
            challengeState={challengeState}
            challengeTeam={challengeTeam}
            challengeTeamRole={challengeTeamRole}
            judgingTeam={judgingTeam}
            facingClass={usesTableMode && challengeTeam?.id === teams[1]?.id ? 'faces-opponent' : 'faces-home'}
            currentBid={biddingState.currentBid}
            wasSuccessful={challengeWasSuccessful}
            onStart={startChallengeTimer}
            onIncrease={increaseTracker}
            onDecrease={decreaseTracker}
            onReview={reviewChallengeResult}
            onConfirm={confirmCardResult}
          />
        ) : isCardChallenge && challengeState !== null ? (
          <CardChallenge
            history={cardHistory[activeQuestion.type]}
            riskJoker={riskJoker}
            key={`${roundIndex}:${activeQuestion.id}`}
            question={activeQuestion}
            challengeState={challengeState}
            challengeTeam={challengeTeam}
            challengeTeamRole={challengeTeamRole}
            judgingTeam={judgingTeam}
            facingClass={usesTableMode && challengeTeam?.id === teams[1]?.id ? 'faces-opponent' : 'faces-home'}
            currentBid={biddingState.currentBid}
            wasSuccessful={challengeWasSuccessful}
            onStart={startChallengeTimer}
            onReturnToQuestion={returnToQuestionAfterMediaError}
            onPauseForCheck={pauseForAnswerCheck}
            onResumeAfterCheck={resumeAfterAnswerCheck}
            onIncrease={increaseTracker}
            onDecrease={decreaseTracker}
            onReview={reviewChallengeResult}
            onConfirm={confirmCardResult}
          />
        ) : <ChallengeScreen
          riskJoker={riskJoker}
          biddingState={biddingState}
          challengeFacingClass={challengeFacingClass}
          challengeFacingTeam={challengeFacingTeam}
          judgingTeam={judgingTeam}
          challengeState={challengeState}
          challengeTeam={challengeTeam}
          challengeTeamRole={challengeTeamRole}
          challengeWasSuccessful={challengeWasSuccessful}
          onConfirmChallengeResult={confirmChallengeResult}
          onDecreaseTracker={decreaseTracker}
          onIncreaseTracker={increaseTracker}
          onIncreaseDoubleTracker={increaseDoubleTracker}
          onReviewChallengeResult={reviewChallengeResult}
          onStartChallengeTimer={startChallengeTimer}
          onStopDurationChallenge={stopDurationChallenge}
          question={activeQuestion}
        />
      ) : null}

      {phase === 'roundScore' ? (
        <RoundScoreScreen
          roundPoints={lastRoundPoints}
          spentJokers={jokerInGame ? spentJokers : undefined}
          message={message}
          onStartNextRound={startNextRound}
          recap={recap}
          nextTeam={teams[currentRound % teams.length]?.name}
          players={players}
          recentPointTeamIds={recentPointTeamIds}
          teams={teams}
        />
      ) : null}

      {phase === 'finished' ? (
        <FinishedScreen
          lastRiskResult={lastRoundPoints === 2 ? message : null}
          onCountdownBeat={countdownBeat}
          paused={paused}
          onWinTie={winner => setTeams(current => current.map(team =>
            team.id === winner.id ? { ...team, score: team.score + 1 } : team))}
          onEditReplaySettings={editReplaySettings}
          onReplayGame={replayGame}
          onResetGame={resetGame}
          players={players}
          teams={teams}
        />
      ) : null}

      {message !== null && phase !== 'roundScore' && phase !== 'finished' ? (
        <p className="status-message" role="status">
          {message}
        </p>
      ) : null}
    </main>
    </>
  );
}
