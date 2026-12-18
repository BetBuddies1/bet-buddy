import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChallengeCardDeck, type ChallengeCard } from '../game/challengeCards';
import { CardChallenge } from './CardChallenge';
import { pauseChallengeForCheck, resumeChallengeAfterCheck } from '../game/challengeTiming';

vi.mock('../game/challengeCards', () => ({ createChallengeCardDeck: vi.fn() }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('CardChallenge', () => {
  let container: HTMLDivElement;
  let root: Root;
  let props: ComponentProps<typeof CardChallenge>;
  let images: HTMLImageElement[];
  const flags: ChallengeCard[] = [
    { id: 'de', answer: 'Deutschland', image: '/de.svg' },
    { id: 'fr', answer: 'Frankreich', image: '/fr.svg' },
    { id: 'it', answer: 'Italien', image: '/it.svg' },
  ];

  function render() { act(() => root.render(<CardChallenge {...props} />)); }
  function button(label: string) {
    const found = [...container.querySelectorAll('button')].find((element) => element.textContent === label || element.getAttribute('aria-label') === label);
    expect(found, label).toBeDefined();
    return found!;
  }
  function click(label: string) { act(() => button(label).click()); }
  function loadMedia() {
    act(() => {
      images.forEach((image) => image.dispatchEvent(new Event('load')));
    });
  }
  function running() {
    props = { ...props, challengeState: { ...props.challengeState, status: 'running', startedAtMs: Date.now() } };
    render();
  }
  function submit() {
    click('Antwort abgegeben');
    props = { ...props, challengeState: pauseChallengeForCheck(props.challengeState) };
    render();
  }
  function holdSolution() {
    const reveal = button('Lösung ansehen');
    // Synthetic events do not register an active hardware pointer in jsdom.
    reveal.setPointerCapture = vi.fn();
    act(() => reveal.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, bubbles: true })));
    expect(reveal.setPointerCapture).toHaveBeenCalledWith(1);
  }
  function releaseSolution() {
    act(() => window.dispatchEvent(new Event('pointerup')));
  }
  function judge(correct = true) {
    submit(); holdSolution(); releaseSolution(); click(correct ? 'Richtig +1' : 'Falsch');
    props = { ...props, challengeState: resumeChallengeAfterCheck(props.challengeState) };
    render();
  }
  function review() {
    props = { ...props, challengeState: { ...props.challengeState, status: 'review', secondsLeft: 0 } };
    render();
  }
  beforeEach(() => {
    vi.mocked(createChallengeCardDeck).mockReturnValue(flags);
    images = [];
    vi.spyOn(window, 'Image').mockImplementation(function () {
      const image = document.createElement('img'); images.push(image); return image;
    });
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    props = {
      question: { id: 'flags', text: 'Flaggen', category: 'welt-orte', type: 'flags', timeLimit: 30 },
      challengeState: { status: 'ready', secondsLeft: 30, totalSeconds: 30, startedAtMs: null, count: 0 },
      challengeTeamRole: { bidder: { id: 'anna', name: 'Anna' }, challengePlayer: { id: 'ben', name: 'Ben' } },
      facingClass: 'faces-opponent', currentBid: 3, wasSuccessful: false,
      onStart: vi.fn(), onPauseForCheck: vi.fn(), onResumeAfterCheck: vi.fn(), onSetHits: vi.fn(), onReview: vi.fn(), onConfirm: vi.fn(), onReturnToQuestion: vi.fn(),
    };
  });
  afterEach(() => {
    act(() => root.unmount()); container.remove(); vi.restoreAllMocks();
  });

  it('loads all flags without showing one or revealing an answer before the timer starts', () => {
    render();
    expect(images).toHaveLength(3);
    expect(container.querySelector('.card-goal')?.textContent).toContain('3Flaggen30 sRatezeit');
    expect(container.querySelectorAll('.card-steps li')).toHaveLength(3);
    expect(container.textContent).toContain('Ben nennt das Land laut');
    expect(container.textContent).not.toContain('Deutschland');
    expect(container.querySelector('img')).toBeNull();
    expect(button('Challenge starten').disabled).toBe(true);
    loadMedia(); click('Challenge starten');
    expect(props.onStart).toHaveBeenCalledTimes(1);
    expect(container.querySelector('img')).toBeNull();
    running();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/de.svg');
    expect(container.querySelector('img')?.alt).not.toContain('Deutschland');
    expect(container.textContent).not.toContain('Deutschland');
  });

  it('rotates skipped cards only after the remaining queue, removes solved cards and finishes only when all are solved', () => {
    render(); loadMedia(); click('Challenge starten'); running();
    click('Überspringen');
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/fr.svg');
    judge();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/it.svg');
    click('Überspringen');
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/de.svg');
    click('Überspringen');
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/it.svg');
    expect(props.onSetHits).toHaveBeenCalledTimes(1);
    expect(props.onReview).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain('Frankreich');
    judge(); judge();
    expect(props.onSetHits).toHaveBeenCalledTimes(3);
    expect(props.onReview).toHaveBeenCalledTimes(1);
    review();
    expect(container.textContent).toContain('Alle Karten gelöst');
    expect(button('Treffer für Deutschland').getAttribute('aria-pressed')).toBe('true');
    click('Treffer für Deutschland');
    expect(props.onSetHits).toHaveBeenLastCalledWith(2);
    expect(container.textContent).not.toContain('Alle Karten gelöst');
    click('Treffer für Deutschland');
    expect(props.onSetHits).toHaveBeenLastCalledWith(3);
  });

  it('rejects duplicate events on the same stale card and actions after wall-clock timeout', () => {
    render(); loadMedia(); click('Challenge starten'); running();
    submit(); holdSolution(); releaseSolution();
    const correct = button('Richtig +1');
    act(() => { correct.click(); correct.click(); });
    expect(props.onSetHits).toHaveBeenCalledTimes(1);
    props = { ...props, challengeState: { ...props.challengeState, status: 'running', elapsedMs: 0, startedAtMs: Date.now() - 31000 } };
    render(); click('Antwort abgegeben'); click('Überspringen');
    expect(props.onSetHits).toHaveBeenCalledTimes(1);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/fr.svg');
  });

  it('shows descriptions only during play and drops forbidden cards without awarding a hit', () => {
    vi.mocked(createChallengeCardDeck).mockReturnValue([
      { id: '1', answer: 'Kaktus', forbidden: ['Wüste', 'Stachel', 'Pflanze'] },
      { id: '2', answer: 'Sofa', forbidden: ['sitzen', 'Couch', 'Wohnzimmer'] },
    ]);
    props = { ...props, question: { ...props.question, type: 'describe' } };
    render();
    expect(container.textContent).not.toContain('Kaktus');
    click('Challenge starten'); running();
    expect(container.querySelector('.card-challenge__side')).toBeNull();
    expect(container.querySelectorAll('.card-challenge__metrics')).toHaveLength(1);
    expect(container.querySelector('.describe-round h2')?.textContent).toBe('Kaktus');
    expect([...container.querySelectorAll('.describe-round li')].map(li => li.textContent)).toEqual(['Wüste', 'Stachel', 'Pflanze']);
    click('Regelverstoß');
    expect(props.onSetHits).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain('Kaktus');
    click('Richtig +1');
    expect(props.onSetHits).toHaveBeenCalledTimes(1);
    expect(props.onReview).toHaveBeenCalledTimes(1);
    review();
    expect(button('Treffer für Kaktus').textContent).toContain('Regelverstoß');
    expect(button('Treffer für Sofa').getAttribute('aria-pressed')).toBe('true');
    click('Treffer für Kaktus');
    expect(props.onSetHits).toHaveBeenLastCalledWith(2);
    click('Treffer für Kaktus');
    expect(props.onSetHits).toHaveBeenLastCalledWith(1);
    expect(button('Treffer für Kaktus').textContent).toContain('Regelverstoß');
  });

  it('keeps mime prompts secret until starting and requires hiding before marking a correct guess', () => {
    vi.mocked(createChallengeCardDeck).mockReturnValue([{ id: 'zip', answer: 'Einen Koffer schließen' }, { id: 'rain', answer: 'Im Regen ein Taxi rufen' }]);
    props = { ...props, question: { ...props.question, type: 'pantomime' } };
    render();
    expect(container.querySelector('section')?.getAttribute('aria-label')).toBe('Ben macht vor · Anna rät');
    expect(container.textContent).not.toContain('Einen Koffer schließen');
    expect(container.textContent).toContain('ohne Worte, Geräusche oder Requisiten');
    click('Challenge starten'); running();
    expect(container.textContent).toContain('Einen Koffer schließen');
    expect(button('Richtig +1').disabled).toBe(true);
    click('Verdecken & vormachen');
    expect(container.textContent).not.toContain('Einen Koffer schließen');
    click('Überspringen');
    expect(button('Überspringen').disabled).toBe(true);
    expect(container.textContent).toContain('Anna schaut weg');
    expect(container.textContent).not.toContain('Im Regen ein Taxi rufen');
    click('Szene anzeigen');
    expect(container.textContent).toContain('Im Regen ein Taxi rufen');
    review();
    expect(container.querySelector('[aria-label="Geheime Szene"]')).toBeNull();
    expect(container.textContent).not.toContain('Szene anzeigen');
    expect(props.onPauseForCheck).not.toHaveBeenCalled();
  });

  it('hides both flag copies during checking and reveals the solution only to the judge while held', () => {
    render(); loadMedia(); click('Challenge starten'); running();
    expect(container.querySelectorAll('img')).toHaveLength(2);
    submit();
    expect(props.onPauseForCheck).toHaveBeenCalledTimes(1);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).not.toContain('Deutschland');
    expect(button('Richtig +1').disabled).toBe(true);
    expect(button('Falsch').disabled).toBe(true);
    holdSolution();
    expect(container.querySelector('.card-challenge__side--judge')?.textContent).toContain('Deutschland');
    expect(container.querySelector('.card-challenge__side--player')?.textContent).not.toContain('Deutschland');
    releaseSolution();
    expect(container.textContent).not.toContain('Deutschland');
    expect(button('Richtig +1').disabled).toBe(false);
    click('Richtig +1');
    expect(props.onSetHits).toHaveBeenCalledTimes(1);
    expect(props.onResumeAfterCheck).toHaveBeenCalledTimes(1);
    props = { ...props, challengeState: resumeChallengeAfterCheck(props.challengeState) }; render();
    expect([...container.querySelectorAll('img')].map((image) => image.getAttribute('src'))).toEqual(['/fr.svg', '/fr.svg']);
  });

  it.each(['pointercancel', 'blur', 'visibilitychange'])('conceals a held solution immediately on %s', (eventName) => {
    render(); loadMedia(); click('Challenge starten'); running(); submit(); holdSolution();
    expect(container.textContent).toContain('Deutschland');
    act(() => (eventName === 'visibilitychange' ? document : window).dispatchEvent(new Event(eventName)));
    expect(container.textContent).not.toContain('Deutschland');
  });

  it('names the flag being concealed and explains how to check it', () => {
    render(); loadMedia(); click('Challenge starten'); running(); submit();
    click('Spielinfo für aktive Person');
    const info = container.querySelector('[role="dialog"]')?.textContent;
    expect(info).toContain('verdeckt die Flagge und pausiert die Uhr');
    expect(info).not.toContain('verdeckt die Karte');
    click('Schließen');
    expect(button('Richtig +1').disabled).toBe(true);
    expect(props.onResumeAfterCheck).not.toHaveBeenCalled();
  });

  it('supports keyboard hold and conceals the answer on key release', () => {
    render(); loadMedia(); click('Challenge starten'); running(); submit();
    const reveal = button('Lösung ansehen');
    act(() => reveal.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })));
    expect(container.textContent).toContain('Deutschland');
    act(() => reveal.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true })));
    expect(container.textContent).not.toContain('Deutschland');
  });

  it('keeps an incorrect answer in the rotation without awarding a hit', () => {
    render(); loadMedia(); click('Challenge starten'); running(); judge(false);
    expect(props.onSetHits).not.toHaveBeenCalled();
    expect(props.onResumeAfterCheck).toHaveBeenCalledTimes(1);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/fr.svg');
    click('Überspringen'); click('Überspringen');
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/de.svg');
    expect(props.onPauseForCheck).toHaveBeenCalledTimes(1);
  });

  it('rejects submitting a stale card immediately after a skip', () => {
    render(); loadMedia(); click('Challenge starten'); running();
    const skip = button('Überspringen'); const submitButton = button('Antwort abgegeben');
    act(() => { skip.click(); submitButton.click(); });
    expect(props.onPauseForCheck).not.toHaveBeenCalled();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/fr.svg');
    submit(); holdSolution();
    expect(container.textContent).toContain('Frankreich');
  });

  it('accepts a timely submitted answer after a long check and never starts a check after expiry', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(50000);
    render(); loadMedia(); click('Challenge starten'); running();
    now.mockReturnValue(79900); submit();
    expect(props.challengeState.secondsLeft).toBe(1);
    now.mockReturnValue(200000); holdSolution(); releaseSolution(); click('Richtig +1');
    expect(props.onSetHits).toHaveBeenCalledTimes(1);
    props = { ...props, challengeState: resumeChallengeAfterCheck(props.challengeState) }; render();
    now.mockReturnValue(200100); click('Antwort abgegeben'); click('Überspringen');
    expect(props.onPauseForCheck).toHaveBeenCalledTimes(1);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/fr.svg');
  });

  it('provides a retry on preload failures without starting a timed challenge', () => {
    render();
    act(() => images[0].dispatchEvent(new Event('error')));
    expect(container.textContent).toContain('nicht vollständig geladen');
    expect(button('Challenge starten').disabled).toBe(true);
    click('Zurück zur Frage');
    expect(props.onReturnToQuestion).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
    expect(props.onReview).not.toHaveBeenCalled();
    click('Medien erneut laden');
    loadMedia();
    expect(button('Challenge starten').disabled).toBe(false);
    expect(props.onStart).not.toHaveBeenCalled();
  });

  it('returns an empty deck to the question without scoring a failed challenge', () => {
    vi.mocked(createChallengeCardDeck).mockReturnValue([]);
    render(); click('Zurück zur Frage');
    expect(props.onReturnToQuestion).toHaveBeenCalledTimes(1);
    expect(props.onReview).not.toHaveBeenCalled();
    expect(props.onConfirm).not.toHaveBeenCalled();
    expect(props.onStart).not.toHaveBeenCalled();
  });
});
