import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Team } from '../game/types';
import './tieBreaker.css';

const cells = 48;
const showMs = 3000;

function guessError(value: string) {
  if (!/^[1-9]\d*$/.test(value)) return 'Bitte eine positive ganze Zahl eingeben.';
  if (Number(value) > cells) return 'Mehr Punkte als Felder. Bitte prüft den Tipp.';
  return '';
}

function makeBoard() {
  const count = 12 + Math.floor(Math.random() * 25);
  const board = Array.from({ length: cells }, (_, i) => i < count);
  for (let i = cells - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [board[i], board[j]] = [board[j], board[i]];
  }
  return { count, board };
}

function PointBoard({ board }: { board: boolean[] }) {
  return <div className="tie-board" role="img" aria-label="Grüne Kreise">
    {board.map((filled, i) => <span key={i} className={filled ? 'is-dot' : undefined} />)}
  </div>;
}

function SecretGuess({ team, onLock }: { team: Team; onLock: (value: number) => void }) {
  const [draft, setDraft] = useState('');
  const error = guessError(draft);
  return <form onSubmit={event => {
    event.preventDefault();
    if (!error) onLock(Number(draft));
  }}>
    <label htmlFor="private-guess">Wie viele grüne Punkte?</label>
    <input id="private-guess" aria-label={`Tipp für ${team.name}`} autoFocus
      autoComplete="off" type="text" inputMode="numeric" value={draft}
      aria-invalid={!!draft && !!error} aria-describedby={draft && error ? 'guess-error' : undefined}
      onChange={event => setDraft(event.target.value)} />
    {draft && error && <p id="guess-error" role="alert">{error}</p>}
    <button className="primary-action" disabled={!!error} type="submit">Tipp verdeckt abgeben</button>
  </form>;
}

type Props = {
  teams: Team[];
  paused: boolean;
  onCountdownBeat?: () => void;
  onCancel: () => void;
  onWin: (team: Team) => void;
};

export function TieBreaker({ teams, paused, onCountdownBeat, onCancel, onWin }: Props) {
  const [contenders, setContenders] = useState(teams);
  const [phase, setPhase] = useState<'ready' | 'show' | 'pass' | 'guess' | 'reveal' | 'result'>('ready');
  const [puzzle, setPuzzle] = useState<{ board: boolean[]; count: number }>({ board: [], count: 0 });
  const [guesses, setGuesses] = useState<number[]>([]);
  const active = contenders[guesses.length];
  const [seconds, setSeconds] = useState(showMs / 1000);
  const remaining = useRef(showMs);
  const beat = useEffectEvent(() => onCountdownBeat?.());
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (phase !== 'guess') heading.current?.focus();
  }, [phase]);

  useEffect(() => {
    if (paused || phase !== 'show') return;
    const deadline = Date.now() + remaining.current;
    let timer: number;
    function schedule(ms: number) {
      // Keep sub-second precision across F2, even if a callback was late.
      timer = window.setTimeout(() => {
        const left = deadline - Date.now();
        if (left <= 0) {
          setPhase('pass');
          return;
        }
        setSeconds(Math.ceil(left / 1000));
        beat();
        schedule(left);
      }, ms === 0 ? 0 : ms % 1000 || 1000);
    }
    schedule(remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, deadline - Date.now());
    };
  }, [paused, phase]);

  function start(next: Team[]) {
    setContenders(next);
    setGuesses([]);
    setPuzzle(makeBoard());
    remaining.current = showMs;
    setSeconds(showMs / 1000);
    onCountdownBeat?.();
    setPhase('show');
  }

  function lock(value: number) {
    if (phase !== 'guess' || !active) return;
    setGuesses([...guesses, value]);
    setPhase(guesses.length + 1 === contenders.length ? 'reveal' : 'pass');
  }

  const results = phase === 'result' ? contenders.map((team, i) => ({
    team, guess: guesses[i], distance: Math.abs(guesses[i] - puzzle.count),
  })).sort((a, b) => a.distance - b.distance) : [];
  const closest = results[0]?.distance;
  const winners = results.filter(row => row.distance === closest).map(row => row.team);
  const names = (active: Team[]) => active.map(team => team.name).join(' · ');

  return <section className="workspace tie-breaker" data-tie-phase={phase} aria-labelledby="tie-title">
    <p className="eyebrow">{phase === 'pass' || phase === 'guess'
      ? `Stechen · Team ${guesses.length + 1} von ${contenders.length}` : 'Stechen · Blitzblick'}</p>
    <h2 id="tie-title" ref={heading} tabIndex={-1}>
      {phase === 'ready' ? 'Wie viele grüne Punkte?' : phase === 'show' ? 'Jetzt schätzen!'
        : phase === 'pass' ? `Handy an ${active.name}`
        : phase === 'guess' ? active.name
        : phase === 'reveal' ? 'Alle Tipps sind verdeckt'
        : winners.length === 1 ? `${winners[0].name} gewinnt das Stechen!` : 'Gleich nah dran!'}
    </h2>
    {phase === 'ready' && <>
      <strong>{names(contenders)}</strong>
      <p>Legt das Handy in die Mitte. Alle schauen gleichzeitig drei Sekunden auf die grünen Kreise.</p>
      <p>Gebt das Handy reihum. Jedes Team tippt verdeckt. Wer am nächsten dran ist, gewinnt einen Punkt. Bei Gleichstand spielen die besten Teams weiter.</p>
      <button type="button" className="primary-action" onClick={() => start(contenders)}>Punkte zeigen · 3 s</button>
    </>}
    {phase === 'show' && <div className="tie-clock" role="timer" data-seconds={seconds}>
      <span>Noch <b>{seconds} s</b></span>
      <progress aria-label="Verbleibende Zeit" value={seconds} max={showMs / 1000} />
    </div>}
    {phase === 'show' && <PointBoard board={puzzle.board} />}
    {phase === 'pass' && <>
      <p>Nur dieses Team schaut jetzt auf das Display.</p>
      <button type="button" className="primary-action" onClick={() => setPhase('guess')}>Tipp eingeben</button>
    </>}
    {phase === 'guess' && <SecretGuess team={active} onLock={lock} />}
    {phase === 'reveal' && <>
      <p>Legt das Handy wieder in die Mitte. Alle dürfen schauen.</p>
      <button type="button" className="primary-action" onClick={() => setPhase('result')}>Auflösen</button>
    </>}
    {phase === 'result' && <>
      <div className="tie-solution">
        <PointBoard board={puzzle.board} />
        <div><strong>{puzzle.count}</strong> grüne Punkte</div>
      </div>
      <table className="tie-results" aria-label="Tipps im Vergleich">
        <thead><tr><th scope="col">Team</th><th scope="col">Tipp</th><th scope="col">Abstand</th></tr></thead>
        <tbody>
          {results.map(({ team, guess, distance }) =>
            <tr key={team.id} className={distance === closest ? 'tie-best' : ''}>
              <th scope="row">{team.name}</th>
              <td>{guess}</td>
              <td>{distance === 0 ? 'Exakt!' : distance}</td>
            </tr>
          )}
        </tbody>
      </table>
      {winners.length === 1 ? <>
        <strong>+1 Punkt für {winners[0].name}</strong>
        <button type="button" className="primary-action" onClick={() => onWin(winners[0])}>Zum Endstand</button>
      </> : <>
        <strong>Noch im Rennen · {names(winners)}</strong>
        <button type="button" className="primary-action" onClick={() => start(winners)}>Noch einmal · 3 s</button>
      </>}
    </>}
    {phase !== 'show' && (phase !== 'result' || winners.length > 1) &&
      <button type="button" className="secondary-action" onClick={onCancel}>Unentschieden behalten</button>}
  </section>;
}
