import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { advanceCardQueue, createCardQueue } from '../game/cardRotation';
import { createChallengeCardDeck, type ChallengeCard } from '../game/challengeCards';
import { getBidAmountDisplay } from '../game/formatters';
import { activityNames } from '../game/questionOrdering';
import { getCurrentChallengeTiming, isFinalCountdown } from '../game/challengeTiming';
import type { ChallengeState } from '../game/challengeTypes';
import type { TeamRoundRole } from '../game/formatters';
import type { Question, Team } from '../game/types';
import { TableResult } from './TableResult';
import './cardChallenge.css';

type CardChallengeProps = {
  riskJoker?: React.ReactNode;
  question: Question;
  challengeState: ChallengeState;
  challengeTeam?: Team;
  challengeTeamRole?: TeamRoundRole;
  judgingTeam?: Team;
  facingClass: string;
  currentBid: number;
  wasSuccessful: boolean;
  onStart: () => void;
  onPauseForCheck: () => void;
  onResumeAfterCheck: () => void;
  onSetHits: (count: number) => void;
  onReview: () => void;
  history?: readonly string[];
  onConfirm: (seen: string[]) => void;
  /** Returns to the question before bidding without changing points or round order. */
  onReturnToQuestion: () => void;
};

/** Preload the complete fixed pool before starting, without showing or playing it. */
function useCardMedia(deck: readonly ChallengeCard[]) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    let pending = deck.filter((card) => card.image).length;
    const cleanups: (() => void)[] = [];
    setState(pending === 0 ? 'ready' : 'loading');
    const timeout = window.setTimeout(() => { if (active && pending > 0) setState('error'); }, 15000);

    for (const card of deck) {
      if (!card.image) continue;
      const media = new Image();
      let settled = false;
      const loaded = () => {
        if (!active || settled) return;
        settled = true;
        pending -= 1;
        if (pending === 0) { window.clearTimeout(timeout); setState('ready'); }
      };
      const failed = () => { if (active) setState('error'); };
      media.addEventListener('load', loaded);
      media.addEventListener('error', failed);
      media.src = card.image;
      if (media.complete && media.naturalWidth > 0) loaded();
      cleanups.push(() => {
        media.removeEventListener('load', loaded);
        media.removeEventListener('error', failed);
      });
    }
    return () => {
      active = false;
      window.clearTimeout(timeout);
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [deck, attempt]);

  return { mediaState: state, retry: () => setAttempt((value) => value + 1) };
}

function TaskCard({ label, title, hint, secret }: {
  label: string;
  title: string;
  hint?: string;
  secret?: boolean;
}) {
  return <div className="card-task">
    <span className="eyebrow">{label}</span>
    <p className="card-challenge__word" aria-label={secret ? 'Geheime Szene' : undefined}>{title}</p>
    {hint && <span>{hint}</span>}
  </div>;
}

export function CardChallenge({
  riskJoker, history,
  question, challengeState, challengeTeam, challengeTeamRole, judgingTeam, facingClass,
  currentBid, wasSuccessful, onStart, onPauseForCheck, onResumeAfterCheck,
  onSetHits, onReview, onConfirm, onReturnToQuestion,
}: CardChallengeProps) {
  const [deck] = useState(() => createChallengeCardDeck(question, Math.random, history));
  const [queue, setQueue] = useState(() => createCardQueue(deck, (card) => card.id));
  const queueRef = useRef(queue);
  const [misses, setMisses] = useState(new Map<string, string>());
  const [solved, setSolved] = useState<string[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const [secretPhase, setSecretPhase] = useState<'hidden' | 'revealed' | 'performing'>('hidden');
  const secretPhaseRef = useRef(secretPhase);
  const [checkPhase, setCheckPhase] = useState<'none' | 'answer' | 'advancing'>('none');
  const checkPhaseRef = useRef(checkPhase);
  const [checkedCard, setCheckedCard] = useState<ChallengeCard | null>(null);
  const [solutionVisible, setSolutionVisible] = useState(false);
  const [solutionSeen, setSolutionSeen] = useState(false);
  const solutionSeenRef = useRef(false);
  const startingRef = useRef(false);
  const currentState = useRef(challengeState);
  currentState.current = challengeState;
  const [infoSide, setInfoSide] = useState<'judge' | 'player' | null>(null);
  const infoRef = useRef<HTMLDivElement>(null);
  const { mediaState, retry } = useCardMedia(deck);
  const current = queue[0];
  const isMime = question.type === 'pantomime';
  const isDescription = question.type === 'describe';
  const isFlag = question.type === 'flags';
  const isReview = challengeState.status === 'review';
  const isRunning = challengeState.status === 'running';
  const isChecking = challengeState.status === 'checking';
  const isLive = isRunning || isChecking;
  const player = challengeTeamRole?.challengePlayer.name ?? challengeTeam?.name ?? 'Dein Buddy';
  const buddy = challengeTeamRole?.bidder.name ?? 'Dein Buddy';
  const judges = judgingTeam?.name ?? 'Gegenteam';
  const gameName = isDescription ? activityNames.describe : isMime ? activityNames.pantomime : activityNames.flags;
  const title = isFlag ? `${player} erkennt Flaggen` : `${player} ${isMime ? 'macht vor' : 'erklärt'} · ${buddy} rät`;

  function changeCheckPhase(phase: typeof checkPhase) { checkPhaseRef.current = phase; setCheckPhase(phase); }
  function changeSecretPhase(phase: typeof secretPhase) { secretPhaseRef.current = phase; setSecretPhase(phase); }
  function hideSolution() { setSolutionVisible(false); }
  useEffect(() => {
    hideSolution();
    if (challengeState.status === 'review') setInfoSide(null);
  }, [challengeState.status]);
  useEffect(() => {
    const conceal = () => setSolutionVisible(false);
    window.addEventListener('pointerup', conceal);
    window.addEventListener('pointercancel', conceal);
    window.addEventListener('blur', conceal);
    document.addEventListener('visibilitychange', conceal);
    return () => {
      window.removeEventListener('pointerup', conceal);
      window.removeEventListener('pointercancel', conceal);
      window.removeEventListener('blur', conceal);
      document.removeEventListener('visibilitychange', conceal);
    };
  }, []);
  useEffect(() => {
    if (infoSide === null) return;
    hideSolution();
    const previousFocus = document.activeElement;
    infoRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [infoSide]);

  function hasTime() {
    return currentState.current.status === 'running' && getCurrentChallengeTiming(currentState.current).secondsLeft > 0;
  }
  function hasCheckingTime() {
    return currentState.current.status === 'checking' && getCurrentChallengeTiming(currentState.current).secondsLeft > 0;
  }
  function setNextQueue(nextQueue: ChallengeCard[]) {
    queueRef.current = nextQueue;
    setQueue(nextQueue);
    if (!isMime && nextQueue[0]) setSeen((cards) => [...new Set([...cards, nextQueue[0].id])]);
  }
  function finish() {
    hideSolution(); setInfoSide(null); changeCheckPhase('none'); onReview();
  }

  function start() {
    if (!current || challengeState.status !== 'ready' || mediaState !== 'ready' || startingRef.current) return;
    startingRef.current = true;
    setSeen((cards) => [...new Set([...cards, current.id])]);
    if (isMime) changeSecretPhase('revealed');
    onStart();
  }

  function markHit(id: string, hit: boolean) {
    if (solved.includes(id) === hit) return;
    const updated = hit ? [...solved, id] : solved.filter(value => value !== id);
    setSolved(updated);
    onSetHits(updated.length);
  }

  function next(outcome: 'solved' | 'skipped' | 'forbidden') {
    if (!current || queueRef.current[0]?.id !== current.id || !hasTime() || checkPhaseRef.current !== 'none') return;
    if (isMime && (secretPhaseRef.current === 'hidden' || (outcome === 'solved' && secretPhaseRef.current !== 'performing'))) return;
    if (outcome === 'forbidden' && !isDescription) return;
    if (outcome === 'solved' && isFlag) return;
    const nextQueue = advanceCardQueue(queueRef.current, outcome === 'skipped' ? 'skipped' : 'solved');
    setNextQueue(nextQueue); changeSecretPhase('hidden');
    if (outcome === 'solved') markHit(current.id, true);
    else setMisses(previous => new Map(previous).set(current.id, outcome === 'forbidden' ? 'Regelverstoß' : 'Übersprungen'));
    if (nextQueue.length === 0) { onReview(); return; }
  }

  function submitAnswer() {
    if (!isFlag || !current || queueRef.current[0]?.id !== current.id || !hasTime() || checkPhaseRef.current !== 'none') return;
    changeCheckPhase('answer'); setCheckedCard(current);
    solutionSeenRef.current = false; setSolutionSeen(false); hideSolution();
    onPauseForCheck();
  }
  function revealSolution() {
    if (!hasCheckingTime() || checkPhaseRef.current !== 'answer' || !checkedCard) return;
    solutionSeenRef.current = true; setSolutionSeen(true); setSolutionVisible(true);
  }
  function beginNextCard(nextQueue: ChallengeCard[]) {
    setNextQueue(nextQueue);
    setCheckedCard(null); hideSolution();
    solutionSeenRef.current = false; setSolutionSeen(false);

    if (nextQueue.length === 0) { changeCheckPhase('none'); onReview(); return; }
    changeCheckPhase('none');
    onResumeAfterCheck();
  }
  function resolveAnswer(wasSolved: boolean) {
    if (!hasCheckingTime() || checkPhaseRef.current !== 'answer' || !solutionSeenRef.current || !checkedCard
      || queueRef.current[0]?.id !== checkedCard.id) return;
    // Claim the answer before callbacks; a double tap cannot count it twice.
    changeCheckPhase('advancing');
    if (wasSolved) markHit(checkedCard.id, true);
    else setMisses(previous => new Map(previous).set(checkedCard.id, 'Falsch'));
    beginNextCard(advanceCardQueue(queueRef.current, wasSolved ? 'solved' : 'skipped'));
  }
  function handleInfoKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); setInfoSide(null); return; }
    if (event.key !== 'Tab') return;
    const buttons = [...(infoRef.current?.querySelectorAll<HTMLButtonElement>('button, a') ?? [])];
    const first = buttons[0]; const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  function metrics(name: string) {
    return <div className="card-challenge__metrics">
      <span className="card-challenge__team">{name}</span>
      <strong data-countdown={isFinalCountdown(challengeState)} aria-label={`${challengeState.secondsLeft} Sekunden verbleibend`}>{challengeState.secondsLeft}<small>s</small></strong>
      <span className="card-challenge__score" key={challengeState.count} data-reached={wasSuccessful}
        aria-label={`${challengeState.count} von ${currentBid} Treffern`}>{challengeState.count} / {currentBid}</span>
    </div>;
  }
  function imageCard() {
    return <div className="card-challenge__flag"><img src={current?.image} alt="Welche Nationalflagge ist das?" draggable={false} /></div>;
  }
  function infoButton(side: 'judge' | 'player') {
    return <button className="card-challenge__info" type="button" aria-label={`Spielinfo für ${side === 'judge' ? 'Gegenteam' : 'aktive Person'}`} onClick={() => setInfoSide(side)}>?</button>;
  }

  return (
    <section className={`card-challenge ${facingClass} ${isLive && !isDescription ? 'card-challenge--table' : ''}`} aria-label={title}>
      {isLive && current && isDescription ? (
        <div className="describe-round" inert={infoSide !== null}>
          <div className="describe-round__header">
            {metrics(gameName)}
            {infoButton('player')}
          </div>
          <div className="describe-round__card">
            <div className="describe-round__target">
              <p className="eyebrow">{player} erklärt</p>
              <h2 data-long={current.answer.length > 10}>{current.answer}</h2>
            </div>
            <div className="describe-round__rules">
              <h3>Verbotene Wörter</h3>
              <ul>{current.forbidden?.map(word => <li key={word}>{word}</li>)}</ul>
            </div>
          </div>
          <p className="describe-round__roles">{buddy} schaut weg · {judges} prüft</p>
          <div className="card-challenge__actions">
            <button type="button" className="secondary-action" onClick={() => next('forbidden')}>Regelverstoß</button>
            <button type="button" className="primary-action" onClick={() => next('solved')}>Richtig +1</button>
            <button type="button" className="secondary-action" onClick={() => next('skipped')}>Überspringen</button>
          </div>
        </div>
      ) : isLive && current ? <>
        <div className="card-challenge__side card-challenge__side--judge" inert={infoSide !== null}>
          {metrics(judges)}
          {isChecking || checkPhase !== 'none' ? <div className="card-challenge__check">
            <span className="card-challenge__pause">Zeit pausiert</span>
            {checkPhase === 'answer' && <>
              <div className="card-challenge__solution" aria-label="Lösungsbereich des Gegenteams">
                {solutionVisible ? <strong>{checkedCard?.answer}</strong> : <span>Lösung mit der Hand abschirmen</span>}
              </div>
              <button type="button" className="secondary-action card-challenge__reveal" aria-label="Lösung ansehen"
                onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture?.(event.pointerId); revealSolution(); }}
                onPointerUp={hideSolution} onPointerCancel={hideSolution} onLostPointerCapture={hideSolution} onBlur={hideSolution}
                onContextMenu={(event) => event.preventDefault()}
                onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); if (!event.repeat) revealSolution(); } }}
                onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); hideSolution(); } }}>
                Lösung ansehen<span>Gedrückt halten</span>
              </button>
              <div className="card-challenge__actions">
                <button className="secondary-action" type="button" disabled={!solutionSeen} onClick={() => resolveAnswer(false)}>Falsch</button>
                <button className="primary-action" type="button" disabled={!solutionSeen} onClick={() => resolveAnswer(true)}>Richtig +1</button>
              </div>
            </>}
          </div> : <>
            {isMime ? <TaskCard label="Treffer zählen"
              title={secretPhase === 'performing' ? `${buddy} rät` : `${buddy} schaut weg`}
              hint={secretPhase === 'performing' ? 'Handlung erkannt? Dann tippt auf „Richtig“.' : `${player} liest die Szene.`} /> : imageCard()}
            <div className="card-challenge__judge-action">
              {isMime ? <button className="primary-action" type="button" disabled={secretPhase !== 'performing'} onClick={() => next('solved')}>Richtig +1</button> : <span>Antwort abwarten · {player}</span>}
              {infoButton('judge')}
            </div>
          </>}
        </div>
        <div className="card-challenge__divider" aria-hidden="true">{isChecking ? 'Prüfung' : gameName}</div>
        <div className="card-challenge__side card-challenge__side--player" inert={infoSide !== null}>
          {metrics(player)}
          {isChecking || checkPhase !== 'none' ? <div className="card-challenge__check card-challenge__check--player">
            <span className="card-challenge__pause">Zeit pausiert</span>
            <p role="status">{judges} prüft die Antwort</p>
          </div> : <>
            {isMime ? <div className="card-challenge__secret">
              {secretPhase === 'revealed' ? <><TaskCard label={`Nur für ${player}`} title={current.answer} secret /><button className="primary-action" type="button" onClick={() => { if (hasTime()) changeSecretPhase('performing'); }}>Verdecken & vormachen</button></>
                : secretPhase === 'hidden' ? <><TaskCard label="Nächste Szene" title={`Nur ${player} schaut`} hint={`${buddy} schaut weg.`} /><button className="primary-action" type="button" onClick={() => {
                    if (!hasTime() || current !== queueRef.current[0]) return;
                    setSeen(cards => [...new Set([...cards, current.id])]);
                    changeSecretPhase('revealed');
                  }}>Szene anzeigen</button></>
                  : <TaskCard label="Szene verdeckt" title={`${player} macht vor`} hint={`${buddy} darf schauen. Nur Mimik und Gesten!`} />}
            </div> : imageCard()}
            <div className={!isFlag ? 'card-challenge__judge-action' : 'card-challenge__actions'}>
              <button className="secondary-action" type="button" disabled={isMime && secretPhase === 'hidden'} onClick={() => next('skipped')}>Überspringen</button>
              {isFlag ? <button className="primary-action" type="button" onClick={submitAnswer}>Antwort abgegeben</button> : infoButton('player')}
            </div>
          </>}
          {isChecking || isFlag ? <div className="card-challenge__player-info">{infoButton('player')}</div> : null}
        </div>
      </> : <>
        {isReview ? <TableResult title={`${challengeTeam?.name ?? player} · ${gameName}`}
          count={challengeState.count} target={currentBid}
          label={`${challengeState.count} von ${currentBid} Treffern`} onConfirm={() => onConfirm(seen)}>
          {riskJoker}
          {queue.length === 0 && <p>{solved.length === deck.length ? 'Alle Karten gelöst!' : 'Alle Karten gespielt.'}</p>}
          <details className="played-cards">
            <summary>{isFlag ? 'Flaggen und Länder prüfen' : isDescription ? 'Gespielte Begriffe prüfen' : 'Gespielte Szenen prüfen'}</summary>
            <p>Tippt auf eine Karte, um den Treffer zu ändern.</p>
            <ul>{deck.filter(card => seen.includes(card.id)).map(card => {
              const hit = solved.includes(card.id);
              return <li key={card.id}>
                <button type="button" aria-pressed={hit} aria-label={`Treffer für ${card.answer}`}
                  onClick={() => markHit(card.id, !hit)}>
                  {card.image && <img src={card.image} alt="" />}
                  <span>{card.answer}<small>{hit ? 'Richtig' : misses.get(card.id) ?? 'Kein Treffer'}</small></span>
                  <b aria-hidden="true">{hit ? '✓' : '+'}</b>
                </button>
              </li>;
            })}</ul>
          </details>
        </TableResult> : !current ? <div className="card-challenge__content"><p>Keine Karten verfügbar. Keinem Team werden Punkte abgezogen.</p><button className="secondary-action" type="button" onClick={onReturnToQuestion}>Zurück zur Frage</button></div>
          : <div className="card-challenge__content" inert={infoSide !== null}>
            <header className="card-challenge__header">
              <p className="eyebrow">{gameName}{question.type === 'flags' && ' · Europa'}</p>
              <h2>{title}</h2>
              <p>{challengeTeam?.name}</p>
            </header>
            <div className="card-goal">
              <span><strong>{currentBid}</strong>{getBidAmountDisplay(currentBid, question).unit}</span>
              <span><strong>{challengeState.totalSeconds} s</strong>{isFlag ? 'Ratezeit' : 'Spielzeit'}</span>
            </div>
            {isDescription ? <ol className="card-steps">
              <li><b>{buddy}</b> schaut weg und rät. {player} und {judges} lesen gemeinsam.</li>
              <li><b>{player}</b> erklärt nur mit Worten. Begriff, Wortteile und die drei Sperrwörter samt Wortformen sind tabu.</li>
              <li><b>{judges}</b> tippt „Richtig“ oder „Regelverstoß“.</li>
            </ol> : isFlag ? <ol className="card-steps">
              <li><b>{player}</b> nennt das Land laut.</li>
              <li>Dann auf <b>„Antwort abgegeben“</b> tippen. Die Uhr pausiert.</li>
              <li><b>{judges}</b> prüft die Lösung und tippt auf „Richtig“ oder „Falsch“.</li>
            </ol> : <ol className="card-steps">
              <li><b>{buddy}</b> schaut weg. Beim Start sieht nur {player} die erste Szene.</li>
              <li>Szene verdecken, dann <b>ohne Worte, Geräusche oder Requisiten</b> vorspielen.</li>
              <li><b>{judges}</b> zählt mit. Die Handlung erkannt? Das reicht für einen Treffer.</li>
            </ol>}
            {mediaState === 'ready' && riskJoker}
            {mediaState === 'loading' ? <p role="status">Karten werden geladen …</p> : null}
            {mediaState === 'error' ? <><p role="alert">Die Medien konnten nicht vollständig geladen werden.</p><button type="button" className="secondary-action" onClick={retry}>Medien erneut laden</button></> : null}
            {mediaState === 'error' ? <button className="secondary-action" type="button" onClick={onReturnToQuestion}>Zurück zur Frage</button> : null}
            <button className="primary-action" type="button" onClick={start} disabled={mediaState !== 'ready'}>Challenge starten</button>
            <button className="card-challenge__finish" type="button" onClick={() => setInfoSide('player')}>Spielinfo</button>
          </div>}
      </>}
      {infoSide !== null ? <div className={`card-challenge__info-backdrop ${infoSide === 'judge' ? 'card-challenge__info-backdrop--judge' : ''}`}>
        <div className="card-challenge__info-dialog" ref={infoRef} role="dialog" aria-modal="true" aria-labelledby="card-info-title" onKeyDown={handleInfoKeys}>
          <h3 id="card-info-title">{gameName} · Spielinfo</h3>
          <p>{isDescription ? `${buddy} schaut weg und rät. ${player} erklärt ohne Gesten. Zielwort, Wortteile und die drei Sperrwörter samt Wortformen sind tabu. Bei „Regelverstoß“ entfällt die Karte ohne Treffer.` : isMime ? `${player} liest die Szene und verdeckt sie. Nur Mimik und Gesten sind erlaubt. ${buddy} rät. Die Handlung sinngemäß zu erkennen reicht. Das Gegenteam bestätigt Treffer.` : <>
            Nenne das Land laut. „Antwort abgegeben“ verdeckt die Flagge und pausiert die Uhr.
            Das Gegenteam schirmt seine Hälfte mit der Hand ab und hält „Lösung ansehen“ gedrückt.
            Nach „Richtig +1“ oder „Falsch“ geht es mit der nächsten Flagge weiter.
          </>}</p>
          <p>Überspringen verbraucht Ratezeit. Ungelöste Karten kommen nach dem Durchlauf wieder, gelöste Karten verschwinden. Jede Karte zählt einmal.</p>
          {isRunning ? <p className="card-challenge__pause">Die Zeit läuft weiter.</p> : null}
          <button className="primary-action" type="button" onClick={() => setInfoSide(null)}>Schließen</button>
          {isLive ? <button className="card-challenge__finish" type="button" onClick={finish}>Beenden & prüfen</button> : null}
        </div>
      </div> : null}
    </section>
  );
}
