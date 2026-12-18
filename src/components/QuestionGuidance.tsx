import { useRef } from 'react';
import type { Question } from '../game/types';

function BidRules({ rules }: { rules: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button className="bid-rule-button" type="button" aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()} aria-label="Was zählt?">
      <span>Was zählt?</span><b aria-hidden="true">i</b>
    </button>
    <dialog className="bid-rules" ref={dialog} aria-labelledby="bid-rule-title">
      <h3 id="bid-rule-title">Was zählt?</h3>
      <p>{rules}</p>
      <button type="button" className="primary-action" onClick={() => dialog.current?.close()}>Zurück zum Gebot</button>
    </dialog>
  </>;
}

export function QuestionGuidance({ question, compact = false }: { question: Question; compact?: boolean }) {
  const hasExample = question.type === 'count' && question.category !== 'koerperlich' && question.exampleAnswer;
  if (!hasExample && !question.answerRules) return null;

  return (
    <div className="question-guidance">
      {hasExample && compact ? (
        <p className="bid-exclusion">
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="10" cy="10" r="8" /><path d="m4 4 12 12" />
          </svg>
          <span>„{question.exampleAnswer}“ zählt nicht<span className="visually-hidden">, auch nicht unter anderem Namen</span></span>
        </p>
      ) : hasExample ? (
        <p className="question-example">
          <span>Beispiel: </span><strong>{question.exampleAnswer}</strong>
          <span className="question-example__exclusion">Zählt nicht – auch nicht unter anderem Namen.</span>
        </p>
      ) : null}
      {question.answerRules && (compact && question.type === 'count'
        ? <BidRules rules={question.answerRules} />
        : <p className="question-answer-rule">{question.answerRules}</p>)}
    </div>
  );
}
