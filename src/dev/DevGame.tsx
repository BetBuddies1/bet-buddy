import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { toCanvas } from 'html-to-image';
import App from '../App';
import type { Phase } from '../appTypes';
import type { ChallengeState } from '../game/challengeTypes';
import type { BiddingState, Question } from '../game/types';
import { scenario, sceneFromLocation, scenes, type Scene, type Scenario } from './scenes';
import { DevicePreview, devWindow, toggleDevice, toolbarHost } from './DevicePreview';
import './dev.css';

type Snapshot = {
  phase: Phase;
  round: number;
  question: Question;
  biddingState: BiddingState | null;
  challengeState: ChallengeState | null;
  setClock: (running: boolean) => void;
};
export type DevSession = {
  initial?: Scenario;
  paused: boolean;
  render: (snapshot: Snapshot) => ReactNode;
};

function sample(scene: Scene, version: number) {
  return { scene, version, initial: scenario(scene) };
}

export function DevGame() {
  if (window === window.top && new URLSearchParams(location.search).get('device') === 's25plus') {
    return <DevicePreview />;
  }
  return <GameSession />;
}

function GameSession() {
  const [game, setGame] = useState(() => sample(sceneFromLocation(), 0));
  const [paused, setPaused] = useState(false);
  function openScene(scene: Scene) {
    for (const target of new Set([window, devWindow])) {
      const url = new URL(target.location.href);
      if (scene === 'home') url.searchParams.delete('scene');
      else url.searchParams.set('scene', scene);
      target.history.replaceState(null, '', url);
    }
    setGame(sample(scene, game.version + 1));
  }
  return <App key={game.version} session={{
    paused, initial: game.initial,
    render: snapshot => <DevBar scene={game.scene} openScene={openScene} snapshot={snapshot} setPaused={setPaused} />,
  }} />;
}

const phases: Record<Phase, string> = {
  welcome: 'Startseite', rules: 'Regeln', setup: 'Einstellungen', teams: 'Teams',
  roundIntro: 'Rundenstart', bidding: 'Bieten', challenge: 'Challenge', roundScore: 'Rundenwertung', finished: 'Finale',
};
const challenges: Record<Question['type'], string> = {
  count: 'Zählen', duration: 'Durchhalten', streak: 'Treffer in Folge', drawing: 'Zeichnen',
  flags: 'Flaggen', pantomime: 'Pantomime', describe: 'Umschreiben',
};

const tiePhases: Record<string, string> = {
  ready: 'Vorbereitung', show: 'Punktfeld', pass: 'Übergabe',
  guess: 'Eingabe', reveal: 'Vor der Auflösung', result: 'Auswertung',
};

function describe({ phase, round, question, biddingState: bid, challengeState: clock }: Snapshot) {
  const team = bid?.status === 'challenge' ? bid.challengeTeamId : bid?.activeTeamId;
  const tie = document.querySelector<HTMLElement>('[data-tie-phase]');
  const step = tie?.dataset.tiePhase;
  const tieStep = step && Object.hasOwn(tiePhases, step) ? step : undefined;
  const time = tie?.querySelector<HTMLElement>('[data-seconds]')?.dataset.seconds;
  const seconds = time ? Number(time) : clock?.secondsLeft;
  const context = [
    bid && 'Runde ' + round,
    tieStep ? 'Stechen · ' + tiePhases[tieStep] : clock ? challenges[question.type] : phases[phase],
    bid?.withJoker && 'Risikojoker ×2',
    team && 'Team ' + team.replace(/^t/, ''), clock?.status === 'checking' && (question.type === 'drawing' ? 'Lesepause' : 'Prüfung'),
    seconds != null && seconds + ' s', clock && clock.count + '/' + bid?.currentBid,
  ].filter(Boolean).join(' · ');
  const state = {
    phase, round, team, question: bid ? question.id : undefined, status: tieStep ? 'tie-' + tieStep : clock?.status,
    seconds, count: clock?.count, bid: bid?.currentBid,
    drawingPhase: document.querySelector<HTMLElement>('[data-drawing-phase]')?.dataset.drawingPhase,
  };
  return { context, state, viewport: innerWidth + '×' + innerHeight, requestId: crypto.randomUUID() };
}

async function capture(main: HTMLElement) {
  const rect = main.getBoundingClientRect();
  const width = Math.ceil(rect.width);
  const top = document.querySelector('.dev-bar')?.getBoundingClientRect().bottom ?? 0;
  const height = Math.min(innerHeight - top, main.offsetHeight);
  const scale = Math.min(1, 2000 / width, 2000 / height);
  // Capture the visible portion of the game only. Toolbar and dialog are siblings.
  const canvas = await toCanvas(main, {
    width, height, pixelRatio: scale, skipFonts: true, backgroundColor: '#020b1f',
    style: { height: main.offsetHeight + 'px', transform: 'translateY(' + Math.min(0, rect.top - top) + 'px)' },
  });
  return canvas.toDataURL('image/png');
}

function DevBar({ snapshot, scene, openScene, setPaused }: {
  snapshot: Snapshot; scene: Scene; openScene: (scene: Scene) => void;
  setPaused: (value: boolean) => void;
}) {
  const [frame, setFrame] = useState<ReturnType<typeof describe> & { image: string; errors: string[] }>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const errors = useRef<string[]>([]);
  const pending = useRef(0);
  const sending = useRef(false);
  const resume = useRef(false);
  const clockRunning = snapshot.challengeState?.startedAtMs != null;

  useEffect(() => {
    const record = (event: ErrorEvent | PromiseRejectionEvent) => {
      const error = 'reason' in event ? event.reason : event.error;
      const label = error instanceof Error ? error.name + ' ' + error.message : event.type;
      const line = label.replace(/https?:\S+|\S+@\S+|[\w-]{30,}/g, '…').replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 200);
      errors.current = errors.current.slice(-4).concat(line);
    };
    window.addEventListener('error', record);
    window.addEventListener('unhandledrejection', record);
    return () => {
      window.removeEventListener('error', record);
      window.removeEventListener('unhandledrejection', record);
    };
  }, []);

  function close(status = '') {
    if (sending.current) return;
    pending.current++;
    dialog.current?.close();
    flushSync(() => {
      setBusy(false); setFrame(undefined); setNote(''); setMessage(status); setPaused(false);
      if (resume.current) snapshot.setClock(true);
    });
    if (previous.current?.isConnected) previous.current.focus({ preventScroll: true });
  }

  async function begin() {
    if (busy) return;
    const token = ++pending.current;
    previous.current = document.activeElement as HTMLElement | null;
    const main = document.querySelector('main')!;
    const details = describe(snapshot);
    resume.current = clockRunning;
    flushSync(() => {
      setBusy(true); setMessage(''); setPaused(true);
      if (clockRunning) snapshot.setClock(false);
    });
    try {
      const image = await capture(main);
      if (token !== pending.current) return;
      flushSync(() => setFrame({ ...details, image, errors: [...errors.current] }));
      dialog.current!.showModal();
      field.current!.focus();
    } catch {
      if (token === pending.current) close('Aufnahme fehlgeschlagen');
    }
  }

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'F2') {
        event.preventDefault(); event.stopPropagation();
        if (!event.repeat) void begin();
      } else if (busy && event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation();
        if (!event.isComposing) close();
      }
    };
    const targets = new Set([window, devWindow]);
    targets.forEach(target => target.addEventListener('keydown', key, true));
    return () => targets.forEach(target => target.removeEventListener('keydown', key, true));
  });

  async function send() {
    if (!frame || !note.trim() || sending.current) return;
    sending.current = true;
    setMessage('Speichern …');
    try {
      const response = await fetch(import.meta.env.BASE_URL + '__devnotes', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bet-Buddy': 'note' },
        body: JSON.stringify({ ...frame, scene: scene === 'home' ? frame.state.phase : scene,
          note: note.trim().replace(/[\p{Cc}\p{Cf}]/gu, ' ') }),
        signal: AbortSignal.timeout(8000), redirect: 'error',
      });
      if (response.status !== 201 || !(await response.json()).id) throw new Error();
      sending.current = false;
      close('Gespeichert');
    } catch {
      sending.current = false;
      setMessage('Speichern fehlgeschlagen. Bitte erneut versuchen.');
    }
  }

  function changeScene(next: Scene) {
    if (scene === 'home' && snapshot.phase !== 'welcome' && !confirm('Laufende Partie für den Szenenwechsel verlassen?')) return;
    openScene(next);
  }
  const toolbar = (
    <nav className="dev-bar" aria-label="Entwicklung" inert={busy || undefined}>
      <strong>DEV</strong>
      <button type="button" aria-pressed={!!toolbarHost} aria-label="Galaxy S25+"
        title={toolbarHost ? 'Mit freier Größe neu starten' : 'In Galaxy-S25+-Größe neu starten'}
        onClick={() => {
          if (snapshot.phase === 'welcome' || confirm('Für den Größenwechsel die Szene neu starten?')) toggleDevice();
        }}>S25+</button>
      <select aria-label="Spielzustand" value={scene} onChange={event => changeScene(event.target.value as Scene)}>
        {Object.entries(scenes).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select>
      <button type="button" aria-label="Szene neu starten" title="Szene neu starten" onClick={() => changeScene(scene)}>↻</button>
      {snapshot.challengeState?.status === 'running' && <button type="button"
        aria-label={clockRunning ? 'Timer pausieren' : 'Timer starten'} onClick={() => snapshot.setClock(!clockRunning)}>
        {clockRunning ? 'Ⅱ' : '▶'} Uhr
      </button>}
      <button type="button" className="dev-capture" onClick={begin} aria-keyshortcuts="F2">Notiz <kbd>F2</kbd></button>
      {!frame && (message || busy) && <output>{message || 'Aufnahme …'}</output>}
    </nav>
  );
  return <>
    {toolbarHost ? createPortal(toolbar, toolbarHost) : toolbar}
    <dialog className="dev-dialog" ref={dialog} aria-labelledby="dev-title" onCancel={event => { event.preventDefault(); close(); }}>
      {frame && <>
        <h2 id="dev-title">Entwicklernotiz</h2>
        <p>{frame.context} · {frame.viewport}</p>
        <img src={frame.image} alt="Aufnahme der Spielansicht" />
        <textarea ref={field} aria-label="Notiz" placeholder="Was ist dir aufgefallen?" value={note} maxLength={500}
          onChange={event => setNote(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!event.repeat) void send();
            }
          }} />
        <p role="status">{message || 'Speichert Bild und Text lokal. Der Text erscheint beim Fix im Git-Commit. Keine privaten Daten eingeben.'}</p>
        <div>
          <button type="button" className="secondary-action" onClick={() => close()}>Abbrechen · Esc</button>
          <button type="button" className="primary-action" disabled={!note.trim() || sending.current} onClick={send}>Senden ↵</button>
        </div>
      </>}
    </dialog>
  </>;
}
