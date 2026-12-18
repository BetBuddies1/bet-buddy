import type { Player, Team } from '../game/types';
import { Scoreboard } from './Scoreboard';

type RoundScoreScreenProps = {
  roundPoints: number;
  spentJokers?: readonly string[];
  message: string | null;
  recap: string | null;
  nextTeam?: string;
  onStartNextRound: () => void;
  players: Player[];
  recentPointTeamIds: string[];
  teams: Team[];
};

export function RoundScoreScreen({
  roundPoints,
  spentJokers,
  message,
  recap,
  nextTeam,
  onStartNextRound,
  players,
  recentPointTeamIds,
  teams,
}: RoundScoreScreenProps) {
  return (
    <section className="workspace score-screen" aria-labelledby="round-score-title">
      <div className="round-controls phase-panel">
        <h2 id="round-score-title" className="turn-label">
          Runde ausgewertet
        </h2>
        {message !== null ? <p className="round-meta">{message}</p> : null}
        {roundPoints === 2 && <strong className="risk-badge">Risikojoker eingesetzt</strong>}
        {recap && <p className="round-recap">{recap}</p>}
        <button className="primary-action" onClick={onStartNextRound} type="button">
          Nächste Runde
        </button>
        {nextTeam && <p className="round-next"><strong>{nextTeam}</strong> eröffnet die nächste Runde.</p>}
      </div>
      <Scoreboard spentJokers={spentJokers} roundPoints={roundPoints} players={players} recentPointTeamIds={recentPointTeamIds} teams={teams} />
    </section>
  );
}
