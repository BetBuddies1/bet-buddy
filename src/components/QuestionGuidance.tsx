import { useId, useRef } from 'react';
import type { Question } from '../game/types';

type IntroSide = 'other' | 'starter';

function CountingRules({ rules, side }: { rules: string; side?: IntroSide }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button className="bid-rule-button" type="button" aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()} aria-label={side === 'other' ? 'Was zählt? (Gegenseite)' : 'Was zählt?'}>
      <span>Was zählt?</span><b aria-hidden="true">i</b>
    </button>
    <dialog className="bid-rules" ref={dialog} aria-labelledby={titleId}>
      <h3 id={titleId}>Was zählt?</h3>
      <p>{rules}</p>
      <button type="button" className="primary-action" onClick={() => dialog.current?.close()}>{side ? 'Zurück zur Frage' : 'Zurück zum Gebot'}</button>
    </dialog>
  </>;
}

export function QuestionGuidance({ question, compact = false, introSide, showRules = true }: {
  question: Question; compact?: boolean; introSide?: IntroSide; showRules?: boolean;
}) {
  const hasExample = question.type === 'count' && question.category !== 'koerperlich' && question.exampleAnswer;
  const rules = showRules && question.answerRules;
  if (!hasExample && !rules) return null;

  return (
    <div className="question-guidance">
      {hasExample ? (
        <p className="question-example" aria-hidden={introSide === 'other'}>
          <span className="question-example__label">Beispielantwort</span>{' '}
          <strong>„{question.exampleAnswer}“</strong>
          <span className="question-example__rule">
            Schon vorgegeben, daher {question.scoring === 'airport' ? 'keine Punkte' : 'kein Treffer'}.
            <span className={compact ? 'visually-hidden' : undefined}> Das gilt auch für andere Bezeichnungen.</span>
          </span>
        </p>
      ) : null}
      {rules && (compact && question.type === 'count'
        ? <CountingRules rules={rules} side={introSide} />
        : <p className="question-answer-rule" aria-hidden={introSide === 'other'}>{rules}</p>)}
    </div>
  );
}
