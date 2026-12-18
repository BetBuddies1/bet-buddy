import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { createDrawingPromptDeck } from '../game/drawingPrompts';
import { DrawingChallenge } from './DrawingChallenge';

vi.mock('../game/drawingPrompts', () => ({ createDrawingPromptDeck: vi.fn(() => ['Schildkröte', 'Pinguin']) }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('DrawingChallenge', () => {
  let container: HTMLDivElement;
  let root: Root;
  let props: ComponentProps<typeof DrawingChallenge>;

  function render() { act(() => root.render(<DrawingChallenge {...props} />)); }

  function click(label: string) {
    const button = [...container.querySelectorAll('button')].find((item) => item.textContent === label || item.getAttribute('aria-label') === label);
    expect(button, `Expected button: ${label}`).toBeDefined();
    act(() => button!.click());
  }

  function startDrawing() {
    click('Begriff anzeigen');
    click('Verdecken & Countdown starten');
    act(() => vi.advanceTimersByTime(5000));
    props = { ...props, challengeState: { ...props.challengeState, status: 'running', startedAtMs: Date.now() } };
    render();
  }

  function continueDrawing(expectedPrompt: string) {
    expect(container.textContent).not.toContain(expectedPrompt);
    click('Begriff anzeigen');
    expect(container.textContent).toContain(expectedPrompt);
    click('Verdecken & weiterzeichnen');
    expect(container.textContent).not.toContain(expectedPrompt);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-04T12:00:00Z'));
    vi.mocked(createDrawingPromptDeck).mockReturnValue(['Schildkröte', 'Pinguin']);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    props = {
      question: { id: 'category', category: 'spiele-kreativitaet', text: 'Zeichnen', type: 'drawing', drawingPrompt: 'category', timeLimit: 60 },
      challengeState: { status: 'ready', count: 0, secondsLeft: 60, totalSeconds: 60, startedAtMs: null, drawingCategory: 'Tiere' },
      challengeTeam: { id: 't1', name: 'Team 1', playerIds: ['anna', 'ben'], score: 0 },
      challengeTeamRole: { bidder: { id: 'anna', name: 'Anna' }, challengePlayer: { id: 'ben', name: 'Ben' } },
      judgingTeam: { id: 't2', name: 'Team 2', playerIds: [], score: 0 },
      facingClass: 'faces-home', currentBid: 2, wasSuccessful: false,
      onPauseForRead: vi.fn(), onResumeAfterRead: vi.fn(),
      onStart: vi.fn(), onIncrease: vi.fn(), onDecrease: vi.fn(), onReview: vi.fn(), onConfirm: vi.fn(),
    };
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('keeps the secret out of the DOM until the drawer explicitly reveals it and hides it before starting time', () => {
    render();
    expect(container.textContent).toContain('Ben zeichnet · Anna rät');
    expect(container.textContent).toContain('Team 2 · zählt mit');
    expect(container.textContent).toContain('Anna schaut weg');
    expect(container.textContent).not.toContain('Schildkröte');
    expect(container.querySelector('svg.drawing-board__surface')).toBeNull();
    click('Begriff anzeigen');
    expect(container.textContent).toContain('Schildkröte');
    expect(props.onStart).not.toHaveBeenCalled();
    click('Verdecken & Countdown starten');
    act(() => vi.advanceTimersByTime(5000));
    expect(props.onStart).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain('Schildkröte');
    expect(container.querySelector('svg.drawing-board__surface')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('conceals the word during the countdown, freezes on F2 and starts only once', () => {
    const beat = vi.fn();
    props.onCountdownBeat = beat;
    render();
    click('Begriff anzeigen');
    click('Verdecken & Countdown starten');
    expect(container.textContent).not.toContain('Schildkröte');
    act(() => vi.advanceTimersByTime(1250));
    expect(beat).toHaveBeenCalledTimes(2);
    props.paused = true;
    render();
    act(() => vi.advanceTimersByTime(10000));
    expect(props.onStart).not.toHaveBeenCalled();
    props.paused = false;
    render();
    act(() => vi.advanceTimersByTime(3749));
    expect(props.onStart).not.toHaveBeenCalled();
    expect(beat).toHaveBeenCalledTimes(5);
    click('Sofort loszeichnen');
    act(() => vi.advanceTimersByTime(1000));
    expect(props.onStart).toHaveBeenCalledTimes(1);
  });

  it('allows one swap without a point or an extension, and limits the number of reading breaks', () => {
    render();
    click('Begriff anzeigen');
    click('Begriff tauschen · 1×');
    expect(container.textContent).toContain('Pinguin');
    expect(container.textContent).not.toContain('Schildkröte');
    click('Begriff getauscht');
    expect(container.textContent).toContain('Pinguin');
    click('Verdecken & Countdown starten');
    click('Sofort loszeichnen');
    const active = { ...props.challengeState, status: 'running' as const, startedAtMs: Date.now() };
    props.challengeState = active;
    render();
    click('Überspringen');
    props.challengeState = { ...active, status: 'checking', startedAtMs: null };
    render();
    act(() => vi.advanceTimersByTime(1800));
    click('Begriff anzeigen');
    click('Begriff tauschen · 1×');
    act(() => vi.advanceTimersByTime(1199));
    expect(props.onResumeAfterRead).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(props.onResumeAfterRead).toHaveBeenCalledTimes(1);
    props.challengeState = active;
    render();
    click('Verdecken & weiterzeichnen');
    for (let i = 0; i < 5; i++) {
      click('Überspringen');
      click('Begriff anzeigen');
      click('Verdecken & weiterzeichnen');
    }
    expect(props.onPauseForRead).toHaveBeenCalledTimes(4);
    expect(props.onIncrease).not.toHaveBeenCalled();
  });

  it('rotates skipped prompts after every other unsolved prompt without restarting the timer', () => {
    vi.mocked(createDrawingPromptDeck).mockReturnValue(['Schildkröte', 'Pinguin', 'Kuh']);
    render();
    startDrawing();
    click('Überspringen');
    expect(props.onIncrease).not.toHaveBeenCalled();
    continueDrawing('Pinguin');
    click('Erraten +1');
    expect(props.onIncrease).toHaveBeenCalledTimes(1);
    expect(container.querySelector('svg.drawing-board__surface')).toBeNull();
    expect(container.textContent).toContain('Die Zeit läuft weiter');
    continueDrawing('Kuh');
    click('Überspringen');
    continueDrawing('Schildkröte');
    click('Überspringen');
    continueDrawing('Kuh');
    expect(props.onStart).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('path')).toHaveLength(0);
    expect(container.textContent).not.toContain('Pinguin');
    expect(props.onIncrease).toHaveBeenCalledTimes(1);
    expect(props.onReview).not.toHaveBeenCalled();
  });

  it('removes solved prompts and finishes early only once all prompts have been solved', () => {
    render();
    startDrawing();
    click('Erraten +1');
    continueDrawing('Pinguin');
    for (let attempt = 0; attempt < 4; attempt += 1) {
      click('Überspringen');
      expect(props.onReview).not.toHaveBeenCalled();
      continueDrawing('Pinguin');
    }
    click('Erraten +1');
    expect(props.onIncrease).toHaveBeenCalledTimes(2);
    expect(props.onReview).toHaveBeenCalledTimes(1);
    props = { ...props, challengeState: { ...props.challengeState, status: 'review', count: 2 } };
    render();
    expect(container.textContent).toContain('Alle Begriffe erraten');
    expect(container.querySelector('[aria-label="2 von 2 Begriffen erraten"]')).not.toBeNull();
    click('−1');
    expect(props.onDecrease).toHaveBeenCalledTimes(1);
  });

  it.each(['hidden', 'revealed', 'drawing'])('hides secrets and locks the board on timeout in the %s phase', (phase) => {
    render();
    startDrawing();
    if (phase !== 'drawing') click('Überspringen');
    if (phase === 'revealed') click('Begriff anzeigen');
    props = { ...props, challengeState: { ...props.challengeState, status: 'review', secondsLeft: 0 } };
    render();
    expect(container.querySelector('svg.drawing-board__surface')).toBeNull();
    expect(container.textContent).not.toContain('Schildkröte');
    expect(container.textContent).not.toContain('Pinguin');
    expect(container.textContent).not.toContain('Begriff anzeigen');
    expect(container.textContent).toContain('Ergebnis-Check');
    expect(container.textContent).toContain('Nicht geschafft');
    click('Erraten +1');
    expect(props.onIncrease).toHaveBeenCalledTimes(1);
    props = { ...props, wasSuccessful: true, challengeState: { ...props.challengeState, count: 2 } };
    render();
    click('−1');
    expect(props.onDecrease).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Ziel erreicht');
    expect(container.textContent).not.toContain('Zeichenzeit');
    expect(container.querySelector('progress')?.value).toBe(2);
    click('Ergebnis bestätigen');
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it.each(['hidden', 'revealed', 'drawing'])('rejects actions after the deadline before the next timer tick in the %s phase', (phase) => {
    render();
    startDrawing();
    if (phase !== 'drawing') click('Überspringen');
    if (phase === 'revealed') click('Begriff anzeigen');
    vi.setSystemTime(Date.now() + 60_000);
    click(phase === 'hidden' ? 'Begriff anzeigen' : phase === 'revealed' ? 'Verdecken & weiterzeichnen' : 'Erraten +1');
    expect(props.onReview).toHaveBeenCalledTimes(1);
    expect(props.onIncrease).not.toHaveBeenCalled();
    expect(props.onStart).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain('Schildkröte');
    expect(container.textContent).not.toContain('Pinguin');
    expect(container.querySelector('svg.drawing-board__surface')).toBeNull();
  });

  it('remembers revealed and swapped words but never counts a still concealed word as seen', () => {
    vi.mocked(createDrawingPromptDeck).mockReturnValue(['Schildkröte', 'Pinguin', 'Kuh']);
    render();
    click('Begriff anzeigen');
    click('Begriff tauschen · 1×');
    click('Verdecken & Countdown starten');
    click('Sofort loszeichnen');
    props.challengeState = { ...props.challengeState, status: 'running', startedAtMs: Date.now() };
    render();
    click('Erraten +1');
    props.challengeState = { ...props.challengeState, status: 'review' };
    render();
    click('Ergebnis bestätigen');
    expect(props.onConfirm).toHaveBeenCalledWith(['Schildkröte', 'Pinguin']);
    expect(container.textContent).not.toContain('Kuh');
  });

  it('only credits distinct prompts that made it to the drawing board, even after swapping', () => {
    render();
    click('Begriff anzeigen');
    click('Begriff tauschen · 1×');
    click('Verdecken & Countdown starten');
    click('Sofort loszeichnen');
    props.challengeState = { ...props.challengeState, status: 'running', startedAtMs: Date.now() };
    render();
    click('Erraten +1');
    click('Begriff anzeigen');
    props.challengeState = { ...props.challengeState, status: 'review', count: 1 };
    render();
    const plus = [...container.querySelectorAll('button')].find(item => item.textContent === 'Erraten +1');
    expect(plus?.disabled).toBe(true);
    expect(container.textContent).not.toContain('Pinguin');
    expect(container.textContent).not.toContain('Schildkröte');
  });

  it('records at most one result from rapid repeated taps on the same card', () => {
    render();
    startDrawing();
    const button = [...container.querySelectorAll('button')].find((item) => item.textContent === 'Erraten +1');
    act(() => {
      button!.click();
      button!.click();
    });
    expect(props.onIncrease).toHaveBeenCalledTimes(1);
    continueDrawing('Pinguin');
  });

  it('uses the opposite orientation for the drawing team and renders fixed logos without an unrelated category', () => {
    props = {
      ...props, facingClass: 'faces-opponent',
      question: { ...props.question, id: 'logos', drawingPrompt: undefined },
      challengeState: { ...props.challengeState, drawingCategory: undefined },
    };
    render();
    expect(container.querySelector('.drawing-challenge.faces-opponent')).not.toBeNull();
    expect(container.textContent).not.toContain('Logos ohne Markennamen');
    click('Zeichenregeln öffnen');
    expect(container.textContent).toContain('Markenlogos');
    expect(container.textContent).toContain('Logos ohne Markennamen');
    expect(container.querySelector('[role="dialog"]')?.textContent).not.toContain('Tiere');
  });

  it('keeps two readable scores, one shared board, judging at the opposite end, and skipping on the drawing side', () => {
    render();
    startDrawing();
    const judge = container.querySelector('.drawing-side--judge');
    const performer = container.querySelector('.drawing-side--performer');
    expect(judge?.getAttribute('aria-label')).toBe('Team 2 zählt mit');
    expect(judge?.textContent).toContain('Erraten +1');
    expect(judge?.textContent).not.toContain('Überspringen');
    expect(performer?.textContent).toContain('Überspringen');
    expect(performer?.textContent).not.toContain('Erraten +1');
    expect(container.querySelectorAll('[aria-label="Zeichenzeit: 60 Sekunden"]')).toHaveLength(2);
    expect(container.querySelectorAll('[aria-label="0 von 2 Begriffen erraten"]')).toHaveLength(2);
    expect(container.querySelectorAll('.drawing-board__surface')).toHaveLength(1);
    expect(container.textContent).toContain('Alles löschen');
    expect(container.textContent).toContain('Rückgängig');
    expect(container.textContent).not.toContain('keine Buchstaben');
    expect(container.textContent).not.toContain('Zeichnen beenden');
  });

  it('opens rules toward the requesting team, disables the canvas, and restores focus and play on close', () => {
    render();
    startDrawing();
    const trigger = container.querySelector<HTMLButtonElement>('[aria-label="Zeichenregeln für Gegenteam öffnen"]')!;
    trigger.focus();
    click('Zeichenregeln für Gegenteam öffnen');
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.classList.contains('drawing-info--judge')).toBe(true);
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(container.querySelector('.drawing-challenge__table')?.hasAttribute('inert')).toBe(true);
    expect(container.querySelector('.drawing-board__surface')?.getAttribute('aria-disabled')).toBe('true');
    expect(dialog?.textContent).toContain('in dieser Info weiter');
    expect(document.activeElement?.textContent).toBe('Zurück zum Spiel');
    click('Zurück zum Spiel');
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(container.querySelector('.drawing-board__surface')?.getAttribute('aria-disabled')).toBe('false');
    click('Zeichenregeln öffnen');
    expect(container.querySelector('[role="dialog"]')?.classList.contains('drawing-info--judge')).toBe(false);
    click('Zeichnen beenden & prüfen');
    expect(props.onReview).toHaveBeenCalledTimes(1);
    expect(props.onStart).toHaveBeenCalledTimes(1);
  });

  it('closes rules automatically when continuous drawing time expires, without exposing a secret', () => {
    render();
    startDrawing();
    click('Überspringen');
    click('Begriff anzeigen');
    click('Zeichenregeln öffnen');
    props = { ...props, challengeState: { ...props.challengeState, status: 'review', secondsLeft: 0 } };
    render();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.textContent).not.toContain('Pinguin');
    expect(container.querySelector('.drawing-board__surface')).toBeNull();
    expect(container.querySelector('[aria-label="0 von 2 Begriffen erraten"]')).not.toBeNull();
    expect(props.onStart).toHaveBeenCalledTimes(1);
  });

  it('keeps keyboard focus in the rules and lets Escape return to the table', () => {
    render();
    startDrawing();
    click('Zeichenregeln öffnen');
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!;
    const buttons = dialog.querySelectorAll('button');
    act(() => buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true })));
    expect(document.activeElement).toBe(buttons[1]);
    act(() => buttons[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })));
    expect(document.activeElement).toBe(buttons[0]);
    act(() => dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('offers a controlled exit instead of starting an empty prompt deck', () => {
    vi.mocked(createDrawingPromptDeck).mockReturnValue([]);
    render();
    expect(container.textContent).toContain('Keine Zeichenbegriffe verfügbar');
    expect(container.textContent).not.toContain('Begriff anzeigen');
    click('Zur Auswertung');
    expect(props.onReview).toHaveBeenCalledTimes(1);
    expect(props.onStart).not.toHaveBeenCalled();
  });
});
