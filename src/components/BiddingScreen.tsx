import { getCategoryLabel } from '../game/categories';
import { formatBidStatus, formatRoundTimeLimit, getBidAmountDisplay, type TeamRoundRole } from '../game/formatters';
import type { BiddingState, Question, Team } from '../game/types';
import { BidDisplay } from './BidDisplay';
import { DrawingCategory } from './DrawingCategory';
import { QuestionGuidance } from './QuestionGuidance';
import { TableSideControls } from './TableMode';
import './bidding.css';

type ActiveBiddingState = Extract<BiddingState, { status: 'bidding' }>;

type BiddingScreenProps = {
  jokerAvailable?: boolean;
  onToggleJoker: () => void;
  activeTeamCanEndBidTurn: boolean;
  activeTeamCanPassBid: boolean;
  activeTeamCanRaiseBid: boolean;
  biddingState: ActiveBiddingState;
  drawingCategory?: string;
  maximumBid?: number;
  onEndBidTurn: () => void;
  onPassBid: () => void;
  onRaiseBid: () => void;
  question: Question;
  teamById: Map<string, Team>;
  teamRoundRoles: Map<string, TeamRoundRole>;
  teams: Team[];
  usesTableMode: boolean;
};

export function BiddingScreen({
  jokerAvailable,
  onToggleJoker,
  activeTeamCanEndBidTurn,
  activeTeamCanPassBid,
  activeTeamCanRaiseBid,
  biddingState,
  drawingCategory,
  maximumBid,
  onEndBidTurn,
  onPassBid,
  onRaiseBid,
  question,
  teamById,
  teamRoundRoles,
  teams,
  usesTableMode,
}: BiddingScreenProps) {
  const activeTeam = teamById.get(biddingState.activeTeamId);
  const holdingTeam =
    biddingState.highestBidTeamId !== null ? teamById.get(biddingState.highestBidTeamId) : undefined;
  const bidLimitMessage = maximumBid !== undefined && !activeTeamCanRaiseBid
    ? `Maximal ${maximumBid} ${getBidAmountDisplay(maximumBid, question).unit ?? 'Antworten'} verfügbar`
    : undefined;

  const highlightRaise = activeTeamCanRaiseBid && !activeTeamCanEndBidTurn;
  const time = question.type === 'duration' || question.type === 'streak'
    ? formatRoundTimeLimit(question) : question.timeLimit + (question.type === 'flags' ? ' s Ratezeit' : ' s');
  const facesOpponent = usesTableMode && biddingState.activeTeamId === teams[1]?.id;
  const actions = (
    <div className="table-side-actions">
      <button type="button" className={`table-side-action-button ${highlightRaise ? 'primary-action' : 'secondary-action'}`}
        data-action="raise" disabled={!activeTeamCanRaiseBid} onClick={onRaiseBid}>
        Einsatz +1
      </button>
      {activeTeamCanEndBidTurn ? (
        <button type="button" className="table-side-action-button primary-action"
          data-action="handoff" onClick={onEndBidTurn}>
          Weitergeben
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 12h16m-7-7 7 7-7 7" />
          </svg>
        </button>
      ) : (
        <button type="button" className={`table-side-action-button ${highlightRaise ? 'secondary-action' : 'primary-action'}`}
          data-action="pass" disabled={!activeTeamCanPassBid} onClick={onPassBid}>
          Passen
        </button>
      )}
    </div>
  );

  function side(team: Team, className: string) {
    return <TableSideControls className={className} team={team} role={teamRoundRoles.get(team.id)}
      actions={team.id === biddingState.activeTeamId ? actions : null} />;
  }

  return (
    <section className={`bid-stage ${usesTableMode ? 'table-mode' : 'bidding-panel'}`}
      aria-label={usesTableMode ? 'Tischmodus für zwei Teams' : 'Einsatzrunde'}>
      {usesTableMode && side(teams[1], 'is-opponent')}
      <div className={`table-center-question ${facesOpponent ? 'faces-opponent' : 'faces-home'}`}
        data-facing-team-id={activeTeam?.id}>
        <div className="table-question-copy">
          <div className="bid-question">
            <div className="bid-topic">
              <span className="visually-hidden">Einsatzrunde</span>
              <span>{getCategoryLabel(question.category)}</span>
              <span className="bid-time">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
                </svg>
                {time}
              </span>
            </div>
            <h2>{question.text}</h2>
            <DrawingCategory category={drawingCategory} />
            <QuestionGuidance question={question} compact />
          </div>
          <div className="bid-offer">
            <BidDisplay currentBid={biddingState.currentBid} question={question}
              statusText={holdingTeam ? formatBidStatus(holdingTeam) : undefined} />
            {bidLimitMessage && <p className="bid-limit" role="status">{bidLimitMessage}</p>}
            {jokerAvailable !== undefined && (
              <div className="bid-stakes">
                {activeTeamCanEndBidTurn && jokerAvailable ? (
                  <button className="bid-joker" type="button" aria-label="Risikojoker" aria-describedby="joker-stakes"
                    aria-pressed={!!biddingState.withJoker} onClick={onToggleJoker}>
                    <span>{biddingState.withJoker ? 'Risikojoker gesetzt' : 'Risikojoker einsetzen'}</span>
                    <small id="joker-stakes">Erfolg +2 · Sonst je +2 für die anderen</small>
                    <span className="joker-switch" aria-hidden="true" />
                  </button>
                ) : biddingState.withJoker ? (
                  <div className="bid-counter" role="status">
                    <b>
                      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M14 1 4 14h7l-1 9 10-13h-7z" />
                      </svg>
                      Risikojoker · 2 Punkte
                    </b>
                    <span>Überbieten hebt den Joker auf</span>
                  </div>
                ) : !jokerAvailable ? <p>Euer Joker ist verbraucht</p> : null}
              </div>
            )}
          </div>
        </div>
      </div>
      {activeTeam && side(usesTableMode ? teams[0] : activeTeam, 'is-active')}
    </section>
  );
}
