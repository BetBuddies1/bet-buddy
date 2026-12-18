import { formatPoints } from '../game/formatters';
import type { Player, Team } from '../game/types';

export function Scoreboard({
  teams,
  players,
  recentPointTeamIds = [],
  spentJokers,
  roundPoints = 1,
}: {
  teams: Team[];
  players: Player[];
  recentPointTeamIds?: string[];
  spentJokers?: readonly string[];
  roundPoints?: number;
}) {
  const playerById = new Map(players.map((player) => [player.id, player]));
  const recentPointTeams = new Set(recentPointTeamIds);

  return (
    <section className="scoreboard" aria-label="Punktestand">
      {teams.map((team) => {
        const hasRecentPoint = recentPointTeams.has(team.id);
        const hasRoundOutcome = recentPointTeamIds.length > 0;
        const missedRecentPoint = hasRoundOutcome && !hasRecentPoint;

        return (
          <article
            className={`score-row ${hasRecentPoint ? 'has-recent-point' : ''} ${
              missedRecentPoint ? 'has-missed-point' : ''
            }`}
            data-recent-point={hasRecentPoint ? 'true' : 'false'}
            data-round-outcome={
              hasRoundOutcome ? (hasRecentPoint ? 'scored' : 'missed') : undefined
            }
            data-team-id={team.id}
            key={team.id}
          >
            <div>
              <h3>{team.name}</h3>
              <p>
                {team.playerIds
                  .map((playerId) => playerById.get(playerId)?.name)
                  .filter(Boolean)
                  .join(' & ')}
              </p>
              {spentJokers && <span className="score-joker" data-spent={spentJokers.includes(team.id)}>
                {spentJokers.includes(team.id) ? 'Joker verbraucht' : 'Joker frei'}
              </span>}
            </div>
            <strong>
              {hasRecentPoint ? (
                <span className="score-delta" aria-label={`${formatPoints(roundPoints)} in dieser Runde`}>
                  +{roundPoints}
                </span>
              ) : null}
              {formatPoints(team.score)}
            </strong>
          </article>
        );
      })}
    </section>
  );
}
