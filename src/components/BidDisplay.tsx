import { getBidAmountDisplay } from '../game/formatters';
import type { Question } from '../game/types';

export function BidDisplay({
  currentBid,
  question,
  statusText,
}: {
  currentBid: number;
  question: Question;
  statusText?: string;
}) {
  const bidAmount = getBidAmountDisplay(currentBid, question);
  const bidLabel = statusText ? 'Höchster Einsatz' : 'Startwert';

  const unit = bidAmount.unit ?? (question.category === 'koerperlich' ? null : currentBid === 1 ? 'Antwort' : 'Antworten');

  return (
    <div className="table-bid-display" role="status" aria-atomic="true" aria-label={bidLabel}>
      <div className="bid-token" data-wide={bidAmount.value.length > 2}>
        <svg viewBox="0 0 160 160" fill="none" aria-hidden="true">
          <circle cx="80" cy="80" r="79" stroke="#52caff" strokeWidth="2" />
          <circle cx="80" cy="80" r="72" stroke="#50cafc" strokeWidth="8" pathLength="120" strokeDasharray="4 6" strokeDashoffset="2" />
          <circle cx="80" cy="80" r="64" stroke="#79ceff" strokeOpacity=".44" />
        </svg>
        <strong>{bidAmount.value}</strong>
        {unit && <span className="table-bid-unit">{unit}</span>}
      </div>
      <span className="bid-holder">
        {statusText && <span className="visually-hidden">Höchster Einsatz </span>}
        {statusText ?? bidLabel}
      </span>
    </div>
  );
}
