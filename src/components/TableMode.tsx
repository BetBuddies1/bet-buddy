import { getCategoryLabel } from '../game/categories';
import { formatBiddingTurnLabel, type TeamRoundRole } from '../game/formatters';
import type { Question, Team } from '../game/types';
import { DrawingCategory } from './DrawingCategory';
import { QuestionGuidance } from './QuestionGuidance';

export function QuestionTablePanel({
  className,
  currentRound,
  drawingCategory,
  question,
  roundCount,
}: {
  className: string;
  currentRound: number;
  drawingCategory?: string;
  question: Question;
  roundCount: number;
}) {
  return (
    <div className={`table-question-panel ${className}`} aria-hidden={className === 'is-opponent'}>
      <p className="eyebrow">Runde {currentRound} von {roundCount}</p>
      <p className="table-question-text">{question.text}</p>
      <QuestionGuidance question={question} />
      <DrawingCategory category={drawingCategory} />
      <p className="round-meta">
        {getCategoryLabel(question.category)} · {question.timeLimit} Sekunden
      </p>
    </div>
  );
}

export function TableSideControls({ className, team, role, actions }: {
  className: string;
  team: Team;
  role?: TeamRoundRole;
  actions: React.ReactNode;
}) {
  const active = !!actions;
  return (
    <div className={`table-side-controls ${className} ${active ? 'has-turn' : 'is-waiting'}`}
      data-active={active} data-team-id={team.id} role="group" aria-label={formatBiddingTurnLabel(team, role)}>
      <div className="bid-team">
        {active && <span className="bid-turn">Am Zug</span>}
        <span>{team.name}</span>
      </div>
      {role && <div className="bid-roles">
        <span><strong>{role.bidder.name}</strong> bietet</span>
        <span><strong>{role.challengePlayer.name}</strong> liefert</span>
      </div>}
      {actions}
    </div>
  );
}
