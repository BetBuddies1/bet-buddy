import type { ReactNode } from 'react';
import './tableResult.css';

type Props = {
  title: string;
  count: number;
  target: number;
  label: string;
  onConfirm: () => void;
  children?: ReactNode;
};

export function TableResult({ title, count, target, label, onConfirm, children }: Props) {
  const success = count >= target;
  return <section className="table-result" data-outcome={success ? 'success' : 'failure'} aria-label="Ergebnis-Check">
    <p className="eyebrow">Ergebnis-Check</p>
    <p className="table-result__name">{title}</p>
    <h3 role="status">{success ? 'Geschafft' : 'Nicht geschafft'}</h3>
    <div className="table-result__tally">
      <strong aria-label={label}>{count}<small> / {target}</small></strong>
      <span>{success ? 'Ziel erreicht' : target - count === 1 ? '1 Treffer fehlt' : `${target - count} Treffer fehlen`}</span>
      <progress aria-label="Treffer bis zum Ziel" value={Math.min(count, target)} max={target} />
    </div>
    {children}
    <button className="primary-action" type="button" onClick={onConfirm}>Ergebnis bestätigen</button>
  </section>;
}
