import { useState } from 'react';
import { TieBreaker } from './TieBreaker';
import {
  formatFinaleHeading,
  formatFinaleScore,
  getSoleWinningTeam,
} from '../game/formatters';
import type { Player, Team } from '../game/types';
import { FinaleConfetti } from './FinaleConfetti';
import { FinaleRanking } from './FinaleRanking';

type FinishedScreenProps = {
  lastRiskResult?: string | null;
  paused: boolean;
  onCountdownBeat?: () => void;
  onWinTie: (team: Team) => void;
  onEditReplaySettings: () => void;
  onReplayGame: () => void;
  onResetGame: () => void;
  players: Player[];
  teams: Team[];
};

export function FinishedScreen({
  lastRiskResult,
  paused,
  onCountdownBeat,
  onWinTie,
  onEditReplaySettings,
  onReplayGame,
  onResetGame,
  players,
  teams,
}: FinishedScreenProps) {
  const [playingTie, setPlayingTie] = useState(false);
  const [tieWinner, setTieWinner] = useState<string>();
  const best = Math.max(...teams.map(team => team.score));
  const leaders = teams.filter(team => team.score === best);
  if (playingTie) {
    return <TieBreaker teams={leaders} paused={paused} onCountdownBeat={onCountdownBeat} onCancel={() => setPlayingTie(false)}
      onWin={team => {
        setPlayingTie(false);
        setTieWinner(team.name);
        onWinTie(team);
      }} />;
  }
  return (
    <section className="workspace score-screen finished-screen" aria-labelledby="finished-title">
      <div className="round-panel hero-panel finale-panel">
        <FinaleConfetti winner={getSoleWinningTeam(teams)} />
        <p className="eyebrow">Finale</p>
        <h2 id="finished-title">{formatFinaleHeading(teams)}</h2>
        <p className="finale-score-line">{formatFinaleScore(teams)}</p>
        {tieWinner && <p className="risk-badge">Stechen gewonnen · {tieWinner} +1</p>}
        {!tieWinner && lastRiskResult && <p className="risk-badge">Risikojoker · {lastRiskResult}</p>}
        {leaders.length > 1 && <button className="secondary-action finale-tie"
          type="button" onClick={() => setPlayingTie(true)}>Stechen spielen</button>}
        <div className="finale-actions">
          <button className="primary-action finale-replay-action" onClick={onReplayGame} type="button">
            Nochmal spielen
          </button>
          <button className="secondary-action" onClick={onEditReplaySettings} type="button">
            Einstellungen ändern
          </button>
          <button className="secondary-action" onClick={onResetGame} type="button">
            Startseite
          </button>
        </div>
      </div>
      <FinaleRanking players={players} teams={teams} />
    </section>
  );
}
