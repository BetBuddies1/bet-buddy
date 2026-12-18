import { formatBiddingTurnLabel, type TeamRoundRole } from '../game/formatters';
import type { Team } from '../game/types';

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
