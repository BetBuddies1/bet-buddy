import { getCategoryLabel } from '../game/categories';
import { formatCompactRoundTime } from '../game/formatters';
import type { Question, Team } from '../game/types';
import { ChallengeIllustration } from './ChallengeIllustration';
import { QuestionGuidance } from './QuestionGuidance';
import './roundIntro.css';

type RoundIntroScreenProps = {
  canSkipCurrentQuestion: boolean;
  drawingCategory?: string;
  onSkipCurrentQuestion: () => void;
  onStartBiddingRound: () => void;
  question: Question;
  roundStartingTeam?: Team;
  mirrored: boolean;
  startsOpposite: boolean;
};

function RoundMark({ question }: { question: Question }) {
  if (question.category === 'koerperlich') return <ChallengeIllustration question={question} />;
  return (
    <svg className="intro-mark" viewBox="0 0 84 72" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g stroke="#86e4ff" strokeWidth="2.5" fill="#087bd8">
        {question.type === 'drawing' ? <>
          <path d="M12 61c4-5 24-9 33-5 9 5-11 9-4 11 7 3 19-9 33-6" fill="none" stroke="#53d7ff" strokeWidth="3" />
          <path d="m23 49 5-17L54 6q4-4 8 0l6 6q4 4 0 8L42 45Z" />
          <path d="m23 49 5-17 14 13Z" fill="#e1f7ff" />
          <path d="m28 32 14 13M49 11l14 14m-29 12 20-20" />
        </> : question.type === 'flags' ? <>
          <path d="M25 64V9m0 5c16-16 24 11 42-1v29c-17 10-25-16-42-1" />
          <path d="M16 64h18" />
        </> : question.type === 'describe' ? <>
          <path d="M40 23h21q10 0 10 10v10q0 9-8 9v9L51 52H40q-10 0-10-10v-9q0-10 10-10Z" fill="#17487d" />
          <path d="M24 10h23q10 0 10 10v12q0 10-10 10H33L21 52V42q-8-1-8-10V20q0-10 11-10Z" />
          <path d="M24 22h21M24 30h14" stroke="white" />
        </> : question.type === 'pantomime' ? <>
          <circle cx="42" cy="17" r="10" />
          <path d="m17 29 15 9 19-1 14-13M42 38v10m-15 15 15-15 15 15" fill="none" strokeWidth="7" />
        </> : <>
          <rect x="17" y="12" width="38" height="50" rx="7" transform="rotate(-13 36 37)" fill="#124b94" />
          <g transform="rotate(10 47 35)">
            <rect x="27" y="8" width="40" height="54" rx="8" />
            <path d="M39 26c1-10 17-11 17 0 0 7-9 6-9 13" fill="none" stroke="white" strokeWidth="5" />
            <circle cx="47" cy="48" r="3" stroke="none" fill="white" />
          </g>
        </>}
      </g>
      <path d="m12 4 2.4 6.6L21 13l-6.6 2.4L12 22l-2.4-6.6L3 13l6.6-2.4ZM73 43l2.4 6.6L82 52l-6.6 2.4L73 61l-2.4-6.6L64 52l6.6-2.4Z" fill="#b7ff2d" />
    </svg>
  );
}

export function RoundIntroScreen({
  canSkipCurrentQuestion, drawingCategory, onSkipCurrentQuestion, onStartBiddingRound,
  question, roundStartingTeam, mirrored, startsOpposite,
}: RoundIntroScreenProps) {
  function face(opposite: boolean) {
    const topic = question.type === 'drawing' && drawingCategory;
    const timed = question.type !== 'duration' && question.type !== 'streak';
    return (
      <div className={opposite ? 'intro-face is-opponent' : 'intro-face'}>
        <RoundMark question={question} />
        <div className="intro-meta" aria-hidden={opposite}>
          <strong>{getCategoryLabel(question.category)}</strong>
          <span>
            {timed && <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
            </svg>}
            {formatCompactRoundTime(question)}
          </span>
        </div>
        <h2 id={opposite ? undefined : 'round-title'} className={topic ? 'intro-topic' : 'intro-question'}
          aria-hidden={opposite} aria-live={opposite ? undefined : 'polite'}>
          {topic || question.text}
        </h2>
        {topic && <p className="intro-prompt" aria-hidden={opposite}>{question.text}</p>}
        <QuestionGuidance question={question} compact introSide={opposite ? 'other' : 'starter'} />
      </div>
    );
  }

  return (
    <section className="round-screen round-preview" aria-labelledby="round-title" data-opposite={startsOpposite}>
      {mirrored && face(true)}
      {face(false)}
      <div className="round-intro-actions">
        {roundStartingTeam && <p className="intro-start">{roundStartingTeam.name} beginnt</p>}
        {canSkipCurrentQuestion && (
          <button type="button" className="secondary-action" aria-label="Frage überspringen" onClick={onSkipCurrentQuestion}>
            Überspringen
          </button>
        )}
        <button type="button" className="primary-action" onClick={onStartBiddingRound}>Einsatzrunde starten</button>
      </div>
    </section>
  );
}
