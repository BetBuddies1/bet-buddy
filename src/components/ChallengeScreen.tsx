import type { ChallengeState } from '../game/challengeTypes';
import { isFinalCountdown } from '../game/challengeTiming';
import {
  formatChallengeGoal,
  formatChallengePerformer,
  formatChallengeProgress,
  formatChallengeRoleContext,
  formatChallengeTimer,
  formatDecreaseTrackerLabel,
  formatIncreaseTrackerLabel,
  type TeamRoundRole,
} from '../game/formatters';
import type { BiddingState, Question, Team } from '../game/types';
import { AnswerRules } from './AnswerRules';
import { ChallengeIllustration } from './ChallengeIllustration';
import { QuestionGuidance } from './QuestionGuidance';

type ActiveChallengeState = Extract<BiddingState, { status: 'challenge' }>;

type ChallengeScreenProps = {
  riskJoker?: React.ReactNode;
  biddingState: ActiveChallengeState;
  challengeFacingClass: string;
  challengeFacingTeam: Team | undefined;
  judgingTeam?: Team;
  challengeState: ChallengeState | null;
  challengeTeam: Team | undefined;
  challengeTeamRole: TeamRoundRole | undefined;
  challengeWasSuccessful: boolean;
  onConfirmChallengeResult: () => void;
  onDecreaseTracker: () => void;
  onIncreaseTracker: () => void;
  onIncreaseDoubleTracker: () => void;
  onReviewChallengeResult: () => void;
  onStartChallengeTimer: () => void;
  onStopDurationChallenge: () => void;
  question: Question;
};

export function ChallengeScreen({
  riskJoker,
  biddingState,
  challengeFacingClass,
  challengeFacingTeam,
  judgingTeam,
  challengeState,
  challengeTeam,
  challengeTeamRole,
  challengeWasSuccessful,
  onConfirmChallengeResult,
  onDecreaseTracker,
  onIncreaseTracker,
  onIncreaseDoubleTracker,
  onReviewChallengeResult,
  onStartChallengeTimer,
  onStopDurationChallenge,
  question,
}: ChallengeScreenProps) {
  const asksForAnswers = question.type === 'count' && question.category !== 'koerperlich';
  const reviewAnswers = challengeState?.status === 'review' && asksForAnswers;
  const goal = formatChallengeGoal(biddingState.currentBid, question);
  return (
    <section className="workspace round-screen" aria-labelledby="challenge-title">
      <div
        className={`round-controls phase-panel challenge-panel ${challengeFacingClass}`}
        data-challenge-status={challengeState?.status ?? 'ready'}
        data-challenge-type={question.type}
        data-facing-team-id={challengeFacingTeam?.id}
      >
        <div className="challenge-context">
          <p className="eyebrow">Challenge</p>
          <h2 id="challenge-title" className="turn-label">
            {formatChallengePerformer(challengeTeam, challengeTeamRole)}{' '}
            {asksForAnswers ? `braucht ${goal}` : `muss ${goal} schaffen`}
          </h2>
          {challengeTeamRole ? (
            <p className="round-meta">
              {formatChallengeRoleContext(challengeTeam, challengeTeamRole)}
              {!challengeFacingTeam && judgingTeam && <> · <strong>{judgingTeam.name} zählt mit</strong></>}
            </p>
          ) : null}
          <p className="round-meta">{question.text}</p>
          <QuestionGuidance question={question} showRules={!reviewAnswers} />
          {challengeState?.drawingCategory ? (
            <p className="drawing-category-callout">
              <span>Zeichen-Kategorie</span>
              <strong>{challengeState.drawingCategory}</strong>
            </p>
          ) : null}
          <ChallengeIllustration question={question} />
          {riskJoker}
        </div>
        {challengeState?.status === 'running' ? (
          <div className="challenge-running-indicator" role="status">
            <span aria-hidden="true" />
            Challenge läuft
          </div>
        ) : null}
        {challengeState !== null ? (
          <>
            <div className="challenge-metrics">
              {question.type !== 'streak' ? (
                <p className="timer-value" data-countdown={isFinalCountdown(challengeState)}>
                  <span className="visually-hidden">{formatChallengeTimer(question, challengeState)}</span>
                  <span aria-hidden="true">{question.type === 'duration' ? 'Restzeit' : 'Timer'}</span>
                  <strong aria-hidden="true">{challengeState.secondsLeft} s</strong>
                </p>
              ) : null}
              <p className="tracker-value" key={challengeState.count}
                data-reached={challengeState.count >= biddingState.currentBid}>
                <span className="visually-hidden">{formatChallengeProgress(question, challengeState.count, biddingState.currentBid)}</span>
                <span aria-hidden="true">{question.type === 'duration' ? 'Gehalten' : question.type === 'streak'
                  ? 'Treffer in Folge' : question.scoring === 'airport' ? 'Punkte' : 'Treffer'}</span>
                <strong aria-hidden="true">{challengeState.count} / {biddingState.currentBid}{question.type === 'duration' && ' s'}</strong>
              </p>
            </div>
            {question.type === 'streak' && challengeState.status !== 'review' ? (
              <div className="action-row">
                <button
                  className="secondary-action tracker-action tracker-action-decrease"
                  onClick={onDecreaseTracker}
                  type="button"
                >
                  -1
                </button>
                <button
                  className="secondary-action tracker-action tracker-action-increase"
                  onClick={onIncreaseTracker}
                  type="button"
                >
                  Treffer +1
                </button>
                {challengeState.count >= biddingState.currentBid ? (
                  <button
                    className="secondary-action"
                    onClick={onReviewChallengeResult}
                    type="button"
                  >
                    Einsatz geschafft
                  </button>
                ) : (
                  <button
                    className="secondary-action"
                    onClick={onReviewChallengeResult}
                    type="button"
                  >
                    Verfehlt
                  </button>
                )}
              </div>
            ) : null}
            {question.type !== 'duration' &&
            question.type !== 'streak' &&
            challengeState.status !== 'review' ? (
              <div className="action-row">
                <button
                  className="secondary-action tracker-action tracker-action-decrease"
                  disabled={challengeState.status === 'ready'}
                  onClick={onDecreaseTracker}
                  type="button"
                >
                  -1
                </button>
                <button
                  className="secondary-action tracker-action tracker-action-increase"
                  disabled={challengeState.status === 'ready'}
                  onClick={onIncreaseTracker}
                  type="button"
                >
                  {formatIncreaseTrackerLabel(question)}
                </button>
                {question.scoring === 'airport' ? (
                  <button className="secondary-action tracker-action" disabled={challengeState.status === 'ready'} onClick={onIncreaseDoubleTracker} type="button">Vollständiger Name +2</button>
                ) : null}
              </div>
            ) : null}
            {challengeState.status !== 'review' && question.type !== 'streak' ? (
              <div className="action-row">
                {challengeState.status === 'ready' ? (
                  <button className="primary-action" onClick={onStartChallengeTimer} type="button">
                    Challenge starten
                  </button>
                ) : null}
                {question.type === 'duration' && challengeState.status === 'running' ? (
                  <button
                    className="secondary-action"
                    onClick={onStopDurationChallenge}
                    type="button"
                  >
                    Stoppen
                  </button>
                ) : null}
                {question.type !== 'duration' ? (
                  <button
                    className="secondary-action"
                    disabled={challengeState.status === 'ready'}
                    onClick={onReviewChallengeResult}
                    type="button"
                  >
                    Auswertung prüfen
                  </button>
                ) : null}
              </div>
            ) : null}
            {challengeState.status === 'review' ? (
              <div
                className="challenge-review"
                data-outcome={challengeWasSuccessful ? 'success' : 'failure'}
              >
                <div className="challenge-review__header">
                  <p className="eyebrow">Ergebnis-Check</p>
                  <p className="challenge-review__result" role="status">
                    {challengeWasSuccessful ? 'Geschafft' : 'Nicht geschafft'}
                  </p>
                  <p className="challenge-review__score">
                    {challengeState.count} / {biddingState.currentBid}
                  </p>
                </div>
                {reviewAnswers ? (
                  <div className="challenge-review__answer-rules">
                    <p className="challenge-review__hint">Prüft gemeinsam, was zählt.</p>
                    <AnswerRules specialRule={question.answerRules} />
                  </div>
                ) : null}
                <div className="challenge-review__stepper" aria-label="Zählwert anpassen">
                  <button
                    className="secondary-action tracker-action tracker-action-decrease"
                    onClick={onDecreaseTracker}
                    type="button"
                  >
                    {formatDecreaseTrackerLabel(question)}
                  </button>
                  <button
                    className="secondary-action tracker-action tracker-action-increase"
                    onClick={onIncreaseTracker}
                    type="button"
                  >
                    {formatIncreaseTrackerLabel(question)}
                  </button>
                  {question.scoring === 'airport' ? (
                    <button className="secondary-action tracker-action" onClick={onIncreaseDoubleTracker} type="button">Vollständiger Name +2</button>
                  ) : null}
                </div>
                <button
                  className={challengeWasSuccessful ? 'primary-action' : 'danger-action'}
                  aria-label="Ergebnis bestätigen"
                  onClick={onConfirmChallengeResult}
                  type="button"
                >
                  {challengeWasSuccessful ? 'Geschafft' : 'Nicht geschafft'} bestätigen
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
