import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from 'react';
import { advanceCardQueue, createCardQueue } from '../game/cardRotation';
import { getCurrentChallengeTiming, isFinalCountdown } from '../game/challengeTiming';
import type { ChallengeState } from '../game/challengeTypes';
import { createDrawingPromptDeck } from '../game/drawingPrompts';
import type { TeamRoundRole } from '../game/formatters';
import type { Question, Team } from '../game/types';
import { TableResult } from './TableResult';
import { DrawingBoard } from './DrawingBoard';
import './drawing.css';

type DrawingChallengeProps = {
  riskJoker?: React.ReactNode;
  question: Question;
  challengeState: ChallengeState;
  challengeTeam?: Team;
  challengeTeamRole?: TeamRoundRole;
  judgingTeam?: Team;
  facingClass: string;
  currentBid: number;
  wasSuccessful: boolean;
  paused?: boolean;
  onCountdownBeat?: () => void;
  onPauseForRead: () => void;
  onResumeAfterRead: () => void;
  onStart: () => void;
  onIncrease: () => void;
  onDecrease: () => void;
  onReview: () => void;
  history?: readonly string[];
  onConfirm: (seen: string[]) => void;
};

function SecretCard() {
  return <svg className="prompt-art" viewBox="0 0 200 146" fill="none" aria-hidden="true">
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M37 99C4 70 61 24 126 36s60 82 7 87" stroke="#52caff" strokeWidth="2" strokeDasharray="2 7" opacity=".55" />
      <rect x="41" y="33" width="79" height="96" rx="13" transform="rotate(-16 41 33)" fill="#12396b" stroke="#4182bf" strokeWidth="2" />
      <g transform="rotate(8 104 70)">
        <rect x="65" y="17" width="80" height="103" rx="13" fill="#0d294e" stroke="#64dbff" strokeWidth="3" />
        <rect x="72" y="24" width="66" height="89" rx="8" fill="#133d69" />
        <path d="M90 56c0-19 31-20 31-2 0 13-16 11-16 23" stroke="#d7f6ff" strokeWidth="8" />
        <circle cx="105" cy="93" r="5" fill="#d7f6ff" />
      </g>
      <path d="M73 135q11-8 22-4t23-5" stroke="#b7ff2d" strokeWidth="3" />
      <g transform="rotate(38 154 94)" stroke="#071939" strokeWidth="2">
        <rect x="144" y="49" width="19" height="65" rx="5" fill="#b7ff2d" />
        <path d="M144 61h19v7h-19zM144 110h19l-9.5 22z" fill="#effaff" />
        <path d="M151 125h5l-2.5 7z" fill="#071939" />
      </g>
      <path d="M29 27v16m-8-8h16m116-14v10m-5-5h10" stroke="#b7ff2d" strokeWidth="3" />
    </g>
  </svg>;
}

export function DrawingChallenge({
  riskJoker, history,
  question, challengeState, challengeTeam, challengeTeamRole, judgingTeam, facingClass,
  onPauseForRead, onResumeAfterRead,
  currentBid, wasSuccessful, paused = false, onCountdownBeat, onStart, onIncrease, onDecrease, onReview, onConfirm,
}: DrawingChallengeProps) {
  const [pendingPrompts, setPendingPrompts] = useState(() => createCardQueue(
    createDrawingPromptDeck(question, challengeState.drawingCategory, Math.random, history), (prompt) => prompt,
  ));
  const [limit] = useState(pendingPrompts.length);
  const seen = useRef(new Set<string>());
  // Reading or exchanging a word does not mean it reached the canvas.
  const [attempted, setAttempted] = useState(() => new Set<string>(challengeState.status === 'running' ? pendingPrompts.slice(0, 1) : []));
  // The direct result preview has no preceding gameplay to populate this set.
  const [previewResult] = useState(() => __BB_DEV__ && challengeState.status === 'review');
  const correctionLimit = previewResult ? currentBid : attempted.size;
  const [drawingNumber, setDrawingNumber] = useState(0);
  const [promptPhase, setPromptPhase] = useState<'hidden' | 'revealed' | 'countdown' | 'drawing'>(() =>
    challengeState.status === 'running' ? 'drawing' : 'hidden',
  );
  const phaseRef = useRef(promptPhase);
  const [countdown, setCountdown] = useState(5);
  const remainingMs = useRef(5000);
  const [swapped, setSwapped] = useState(false);
  const reading = challengeState.status === 'checking';
  const [exhausted, setExhausted] = useState(false);
  const [infoSide, setInfoSide] = useState<'judge' | 'performer' | null>(null);
  const infoRef = useRef<HTMLDivElement>(null);
  const drawer = challengeTeamRole?.challengePlayer.name ?? challengeTeam?.name ?? 'Der Zeichner';
  const guesser = challengeTeamRole?.bidder.name ?? 'Dein Buddy';
  const judges = judgingTeam?.name ?? 'Die anderen Teams';
  const isReview = challengeState.status === 'review';
  const isRunning = challengeState.status === 'running';
  const timeExpired = isRunning && getCurrentChallengeTiming(challengeState).secondsLeft <= 0;
  const isDrawing = !isReview && !timeExpired && promptPhase === 'drawing';
  const currentPrompt = pendingPrompts[0];

  useEffect(() => {
    if (isReview) setInfoSide(null);
  }, [isReview]);

  useEffect(() => {
    if (infoSide === null) return;
    const previousFocus = document.activeElement;
    infoRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [infoSide]);

  function handleInfoKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); setInfoSide(null); return; }
    if (event.key !== 'Tab') return;
    const buttons = Array.from(infoRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    if (buttons.length === 0) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function metrics() {
    return <div className="drawing-challenge__metrics">
      <strong data-countdown={isFinalCountdown(challengeState)} aria-label={`Zeichenzeit: ${challengeState.secondsLeft} Sekunden`}>
        {challengeState.secondsLeft}<small>s</small>
      </strong>
      <span key={challengeState.count} data-reached={wasSuccessful} aria-label={`${challengeState.count} von ${currentBid} Begriffen erraten`}>
        <b>{challengeState.count}</b> / {currentBid} <small>Treffer</small>
      </span>
    </div>;
  }

  function changePromptPhase(phase: typeof promptPhase) {
    if (phase === 'drawing' && currentPrompt) setAttempted(words => new Set(words).add(currentPrompt));
    phaseRef.current = phase;
    setPromptPhase(phase);
  }

  function canContinue() {
    if (isReview) return false;
    if (isRunning && getCurrentChallengeTiming(challengeState).secondsLeft <= 0) {
      changePromptPhase('hidden');
      onReview();
      return false;
    }
    return true;
  }

  function revealPrompt() {
    if (!canContinue() || phaseRef.current !== 'hidden' || currentPrompt === undefined) return;
    seen.current.add(currentPrompt);
    changePromptPhase('revealed');
  }

  function beginDrawing() {
    if (!canContinue() || phaseRef.current !== 'revealed' || currentPrompt === undefined) return;
    if (isRunning || reading) {
      changePromptPhase('drawing');
      if (reading) onResumeAfterRead();
    } else {
      changePromptPhase('countdown');
      onCountdownBeat?.();
    }
  }

  function startNow() {
    if (paused || phaseRef.current !== 'countdown' || challengeState.status !== 'ready') return;
    changePromptPhase('drawing');
    onStart();
  }

  const tick = useEffectEvent((seconds: number) => {
    if (seconds <= 0) {
      if (reading) onResumeAfterRead();
      else startNow();
    } else {
      setCountdown(seconds);
      if (!reading) onCountdownBeat?.();
    }
  });

  // Revealing or swapping during a read must never reset its deadline.
  const handoff = promptPhase === 'countdown' && challengeState.status === 'ready';
  useEffect(() => {
    if (paused || (!handoff && !reading)) return;
    const deadline = Date.now() + remainingMs.current;
    let timer: number;
    function schedule(ms: number) {
      timer = window.setTimeout(() => {
        const left = deadline - Date.now();
        tick(Math.ceil(left / 1000));
        if (left > 0) schedule(left);
      }, ms % 1000 || Math.min(ms, 1000));
    }
    schedule(remainingMs.current);
    return () => {
      clearTimeout(timer);
      remainingMs.current = Math.max(0, deadline - Date.now());
    };
  }, [paused, handoff, reading]);

  function swapPrompt() {
    if (swapped || pendingPrompts.length < 2 || phaseRef.current !== 'revealed' || !canContinue()) return;
    const next = advanceCardQueue(pendingPrompts, 'skipped');
    seen.current.add(next[0]);
    setPendingPrompts(next);
    setSwapped(true);
  }

  function nextPrompt(wasGuessed: boolean) {
    if (!isRunning || !canContinue() || phaseRef.current !== 'drawing') return;
    changePromptPhase('hidden');
    const nextPrompts = advanceCardQueue(pendingPrompts, wasGuessed ? 'solved' : 'skipped');
    setPendingPrompts(nextPrompts);
    setSwapped(false);
    setDrawingNumber((number) => number + 1);
    if (wasGuessed) onIncrease();
    if (nextPrompts.length === 0) {
      setExhausted(true);
      onReview();
    } else if (drawingNumber < 4 && challengeState.startedAtMs !== null) {
      remainingMs.current = 3000;
      setCountdown(3);
      onPauseForRead();
    }
  }

  return (
    <section
      className={`drawing-challenge ${facingClass}`}
      aria-labelledby="drawing-title"
      data-drawing-phase={isReview || timeExpired ? 'review' : promptPhase}
    >
      <h2 id="drawing-title" className="visually-hidden">{drawer} zeichnet · {guesser} rät</h2>
      <div className="drawing-challenge__table" inert={infoSide !== null} aria-hidden={infoSide !== null ? true : undefined}>
      {isReview ? (
        <TableResult title={`${challengeTeam?.name ?? drawer} · Zeichnen`}
          count={challengeState.count} target={currentBid}
          label={`${challengeState.count} von ${currentBid} Begriffen erraten`}
          onConfirm={() => onConfirm([...seen.current])}>
          {riskJoker}
          {exhausted && challengeState.count === limit && <p>Alle Begriffe erraten!</p>}
          <div className="table-result__edit">
            <p>{correctionLimit === 1 ? '1 Begriff gespielt' : `${correctionLimit} Begriffe gespielt`} · Treffer prüfen</p>
            <button type="button" className="secondary-action" onClick={onDecrease} disabled={challengeState.count === 0}>−1</button>
            <button type="button" className="secondary-action" onClick={onIncrease} disabled={challengeState.count >= correctionLimit}>Erraten +1</button>
          </div>
        </TableResult>
      ) : <>
      {isDrawing && <section className="drawing-side drawing-side--judge" aria-label={`${judges} zählt mit`}>
        <div className="drawing-side__label">
          <span>{judges} · zählt mit</span>
          <button className="drawing-info-button" type="button" aria-label="Zeichenregeln für Gegenteam öffnen" onClick={() => setInfoSide('judge')}>i</button>
        </div>
        {metrics()}
        <button className="primary-action" type="button" onClick={() => nextPrompt(true)} disabled={!isRunning || !isDrawing}>Erraten +1</button>
      </section>}
      {timeExpired ? (
        <div className="drawing-secret">
          <h3>Zeit abgelaufen</h3>
          <button className="secondary-action" type="button" onClick={onReview}>Zur Auswertung</button>
        </div>
      ) : currentPrompt === undefined ? (
        <div className="drawing-secret">
          <h3>Keine Zeichenbegriffe verfügbar</h3>
          <p>Diese Aufgabe kann gerade nicht gespielt werden. Prüft das Ergebnis gemeinsam.</p>
          <button className="secondary-action" type="button" onClick={onReview}>Zur Auswertung</button>
        </div>
      ) : isDrawing ? (
        <>
          <DrawingBoard
            key={drawingNumber}
            disabled={!isRunning || infoSide !== null}
            rotated={facingClass === 'faces-opponent'}
          />
        </>
      ) : promptPhase === 'countdown' ? (
        <div className="drawing-secret drawing-countdown">
          <p className="eyebrow">Begriff verdeckt</p>
          <h3>Handy auf den Tisch!</h3>
          <p>{guesser} darf wieder hinschauen.</p>
          <strong key={countdown} role="timer" aria-label={`Start in ${countdown} Sekunden`}>{countdown}</strong>
          <p>Dann starten {challengeState.totalSeconds} Sekunden Zeichenzeit.</p>
          <button type="button" className="secondary-action" onClick={startNow}>Sofort loszeichnen</button>
        </div>
      ) : (
        <div className="drawing-secret drawing-prompt">
          <div className="prompt-header">
            <p className="eyebrow">Zeichnen · {challengeState.drawingCategory ?? 'Markenlogos'}</p>
            <button type="button" className="drawing-info-button" aria-label="Zeichenregeln öffnen" onClick={() => setInfoSide('performer')}>i</button>
          </div>
          <div className="prompt-focus">
            {promptPhase === 'hidden' && !isRunning && !reading && <SecretCard />}
            <h3>Nur {drawer} schaut</h3>
            <p>{guesser} schaut weg. Schirmt das Handy ab.</p>
            {promptPhase === 'revealed' && <>
              <p className="drawing-secret__word" aria-label="Geheimer Zeichenbegriff">{currentPrompt}</p>
              {pendingPrompts.length > 1 && <button className="prompt-swap" type="button"
                onClick={swapPrompt} disabled={swapped}>{swapped ? 'Begriff getauscht' : 'Begriff tauschen · 1×'}</button>}
            </>}
          </div>
          <div className="prompt-footer">
            {isRunning || reading ? metrics() : <>
              <p className="drawing-goal">
                <strong>{currentBid} {currentBid === 1 ? 'Begriff' : 'Begriffe'}</strong> in <strong>{challengeState.totalSeconds} Sekunden</strong>
              </p>
              {riskJoker}
            </>}
            {reading ? <div role="status" className="reading-clock" data-seconds={countdown}>
              <span>Lesepause {drawingNumber}/4</span><span>Weiter in <b>{countdown} s</b></span>
              <span className="reading-clock__track" aria-hidden="true" />
            </div> : isRunning ? <p className="drawing-time-note" role="status">Die Zeit läuft weiter.</p>
              : promptPhase === 'revealed' ? <p className="drawing-time-note">Nach dem Verdecken bleiben 5 Sekunden, um das Handy abzulegen.</p>
              : <p className="drawing-judges">{judges} · zählt mit</p>}
            {promptPhase === 'revealed' ? (
              <button className="primary-action" type="button" onClick={beginDrawing}>
                {isRunning || reading ? 'Verdecken & weiterzeichnen' : 'Verdecken & Countdown starten'}
              </button>
            ) : (
              <button className="primary-action" type="button" onClick={revealPrompt}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M2 12Q12-3 22 12Q12 27 2 12Z" /><circle cx="12" cy="12" r="3" />
                </svg>
                Begriff anzeigen
              </button>
            )}
          </div>
        </div>
      )}
      {isDrawing && <section className="drawing-side drawing-side--performer" aria-label={`${drawer} zeichnet`}>
        <div className="drawing-side__status">
          {metrics()}
          <button className="drawing-info-button" type="button" aria-label="Zeichenregeln öffnen" onClick={() => setInfoSide('performer')}>i</button>
        </div>
        {isDrawing ? <button className="secondary-action" type="button" onClick={() => nextPrompt(false)} disabled={!isRunning}>Überspringen</button> : null}
      </section>}
      </>}
      </div>
      {infoSide !== null ? <div
        ref={infoRef}
        className={`drawing-info ${infoSide === 'judge' ? 'drawing-info--judge' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawing-info-title"
        onKeyDown={handleInfoKeys}
      >
        <h3 id="drawing-info-title">{drawer} zeichnet · {guesser} rät</h3>
        <p>{challengeState.drawingCategory ?? 'Markenlogos'} · {judges} zählt mit.</p>
        <p>Nur zeichnen: keine Buchstaben, Zahlen, gesprochenen Hinweise oder Gesten. Logos ohne Markennamen.</p>
        <p>{guesser} schaut beim neuen Begriff weg. Schirmt das Handy kurz ab oder nehmt es zum Lesen hoch. {drawer} bestätigt eine richtige Antwort mündlich; {judges} tippt „Erraten +1“.</p>
        <p>Erratene Begriffe verschwinden. Übersprungene kommen nach dem Durchlauf wieder. Bei den ersten vier Wechseln pausiert die Uhr bis zu 3 Sekunden, bis der Begriff verdeckt ist. Ein Tausch pro Anzeige verlängert die Pause nicht. Danach läuft die Zeit auch in dieser Info weiter.</p>
        <button className="primary-action" type="button" onClick={() => setInfoSide(null)}>Zurück zum Spiel</button>
        {isRunning || reading ? <button className="drawing-finish" type="button" onClick={() => { setInfoSide(null); onReview(); }}>Zeichnen beenden &amp; prüfen</button> : null}
      </div> : null}
    </section>
  );
}
