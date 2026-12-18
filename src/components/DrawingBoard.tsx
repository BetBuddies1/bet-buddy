import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';

type Point = { x: number; y: number };
type Stroke = { d: string; width: number; erase: boolean; aspect: number };
type Draft = {
  pointer: number;
  aspect: number;
  last: Point;
  prefix: string;
  width: number;
  erase: boolean;
  moved: boolean;
};
type DrawingBoardProps = {
  disabled: boolean;
  rotated?: boolean;
  resetKey?: string | number;
};

const widths = [3, 5, 9];
const sizes = ['Fein', 'Mittel', 'Dick'];

function strokeOf({ last, moved, prefix, width, erase, aspect }: Draft): Stroke {
  return { d: prefix + (moved ? ` L ${last.x} ${last.y}` : ' l 0.1 0.1'), width, erase, aspect };
}

const Line = memo(function Line({ stroke }: { stroke: Stroke }) {
  // Fit the original drawing proportionally when the phone turns.
  return <svg width="100%" height="100%" viewBox={`0 0 ${1000 * stroke.aspect} 1000`} preserveAspectRatio="xMidYMid meet">
    <path d={stroke.d} transform={`scale(${stroke.aspect} 1)`} fill="none" stroke={stroke.erase ? '#fff' : 'currentColor'}
      strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
  </svg>;
});

function pointAt(event: { clientX: number; clientY: number }, bounds: DOMRect, rotated: boolean): Point {
  const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
  const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
  return {
    x: Math.round((rotated ? 1 - x : x) * 1000),
    y: Math.round((rotated ? 1 - y : y) * 1000),
  };
}

export function DrawingBoard({ disabled, rotated = false, resetKey }: DrawingBoardProps) {
  // A null operation clears the sheet. Undoing it restores the whole drawing.
  const [history, setHistory] = useState<{ ops: (Stroke | null)[]; cursor: number }>({ ops: [], cursor: 0 });
  const [size, setSize] = useState(1);
  const [erase, setErase] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [preview, setPreview] = useState<Stroke>();
  const surface = useRef<SVGSVGElement>(null);
  const active = useRef<Draft | null>(null);
  const frame = useRef<number | null>(null);
  const past = history.ops.slice(0, history.cursor);
  const visible = past.slice(past.lastIndexOf(null) + 1);

  function commit(op: Stroke | null) {
    setHistory(({ ops, cursor }) => ({ ops: [...ops.slice(0, cursor), op], cursor: cursor + 1 }));
  }

  function stopStroke(save = true) {
    const draft = active.current;
    if (!draft) return;
    active.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (surface.current?.hasPointerCapture?.(draft.pointer)) surface.current.releasePointerCapture(draft.pointer);
    if (save) commit(strokeOf(draft));
    setPreview(undefined);
  }

  useLayoutEffect(() => {
    if (disabled) { stopStroke(); setConfirmClear(false); }
  }, [disabled]);

  useLayoutEffect(() => {
    stopStroke(false);
    setHistory({ ops: [], cursor: 0 });
    setConfirmClear(false);
  }, [resetKey]);

  useLayoutEffect(() => {
    const stop = () => stopStroke();
    window.addEventListener('blur', stop);
    return () => { window.removeEventListener('blur', stop); stopStroke(false); };
  }, []);

  useEffect(() => {
    if (!confirmClear) return;
    const timeout = window.setTimeout(() => setConfirmClear(false), 2200);
    return () => window.clearTimeout(timeout);
  }, [confirmClear]);

  function startStroke(event: PointerEvent<SVGSVGElement>) {
    if (disabled || active.current || event.button !== 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setConfirmClear(false);
    const last = pointAt(event, bounds, rotated);
    active.current = {
      pointer: event.pointerId, aspect: bounds.width / bounds.height, last, prefix: `M ${last.x} ${last.y}`, moved: false,
      width: erase ? 26 : widths[size], erase,
    };
    setPreview(strokeOf(active.current));
  }

  function extendStroke(event: PointerEvent<SVGSVGElement>) {
    const draft = active.current;
    if (disabled || !draft || draft.pointer !== event.pointerId) return;
    if (event.currentTarget.closest('[inert]')) { stopStroke(); return; }
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    if (Math.abs(bounds.width / bounds.height - draft.aspect) > .01) { stopStroke(); return; }
    event.preventDefault();
    const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const sample of [...samples, event]) {
      const next = pointAt(sample, bounds, rotated);
      const { x, y } = draft.last;
      if (next.x === x && next.y === y) continue;
      // Join midpoint-to-midpoint curves with the actual sample as the control point.
      if (draft.moved) draft.prefix += ` Q ${x} ${y} ${(x + next.x) / 2} ${(y + next.y) / 2}`;
      draft.moved = true;
      draft.last = next;
    }
    if (event.type === 'pointerup') { stopStroke(); return; }
    if (frame.current === null) {
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        if (active.current) setPreview(strokeOf(active.current));
      });
    }
  }

  function cancel(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerId === active.current?.pointer) stopStroke();
  }

  function moveCursor(delta: number) {
    stopStroke(false);
    setConfirmClear(false);
    setHistory(({ ops, cursor }) => ({ ops, cursor: Math.max(0, Math.min(ops.length, cursor + delta)) }));
  }

  return (
    <div className="drawing-board">
      <svg ref={surface} className="drawing-board__surface" role="img"
        aria-label={disabled ? 'Zeichenfläche gesperrt' : 'Zeichenfläche: mit Finger oder Stift zeichnen'}
        aria-disabled={disabled}
        onPointerDown={startStroke} onPointerMove={extendStroke} onPointerUp={extendStroke}
        onPointerCancel={cancel} onLostPointerCapture={cancel}>
        {visible.map((stroke, index) => stroke && <Line key={index} stroke={stroke} />)}
        {preview && <Line stroke={preview} />}
      </svg>
      <div className="drawing-board__tools" role="group" aria-label="Zeichenwerkzeuge">
        <button type="button" disabled={disabled} aria-pressed={!erase}
          aria-label={`Stift, ${sizes[size]}. ${erase ? 'Stift wählen' : 'Strichstärke wechseln'}`}
          onClick={() => { setConfirmClear(false); if (!erase) setSize((size + 1) % widths.length); setErase(false); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r={widths[size]} fill="currentColor" /></svg>
          {sizes[size]}
        </button>
        <button type="button" disabled={disabled} aria-pressed={erase}
          onClick={() => { setConfirmClear(false); setErase(!erase); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="3,14 14,3 22,11 12,21 10,21" /><line x1="8" y1="9" x2="16" y2="17" /></svg>
          Radierer
        </button>
        {[-1, 1].map(delta => (
          <button key={delta} type="button" disabled={disabled || (delta < 0 ? !past.length : history.cursor === history.ops.length)}
            onClick={() => moveCursor(delta)}>
            <svg viewBox="0 0 24 24" aria-hidden="true" className={delta > 0 ? 'redo' : ''}>
              <polyline points="9,4 3,10 9,16" /><polyline points="4,10 14,10 18,11 20,14 20,19" />
            </svg>
            {delta < 0 ? 'Rückgängig' : 'Wiederholen'}
          </button>
        ))}
        <button type="button" disabled={disabled || visible.length === 0} data-confirm={confirmClear}
          onClick={() => {
            stopStroke();
            if (confirmClear) { commit(null); setErase(false); }
            setConfirmClear(!confirmClear);
          }}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <polyline points="6,7 7,21 17,21 18,7" /><polyline points="3,6 21,6" /><polyline points="9,6 9,3 15,3 15,6" />
          </svg>
          {confirmClear ? 'Wirklich?' : 'Alles löschen'}
        </button>
      </div>
    </div>
  );
}
