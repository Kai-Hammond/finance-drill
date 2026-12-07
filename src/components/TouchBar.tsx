import type { MutableRefObject, PointerEvent as RPointerEvent, MouseEvent as RMouseEvent } from 'react';
import type { Question } from '../data/schema';
import { SHEET_FUNCTION_HINT } from '../engine/functions';
import type { InputApi } from './inputs';

/** Keep focus (and the on-screen keyboard) in the answer box when a button is tapped. */
const hold = (e: RPointerEvent | RMouseEvent) => e.preventDefault();

type Chip = { label: string; text: string; back?: number };

const LATEX_CHIPS: Chip[] = [
  { label: 'a/b', text: '\\frac{}{}', back: 3 },
  { label: '\\frac{', text: '\\frac{' },
  { label: '{', text: '{' },
  { label: '}', text: '}' },
  { label: 'x^', text: '^{}', back: 1 },
  { label: 'x_', text: '_{}', back: 1 },
  { label: '(', text: '(' },
  { label: ')', text: ')' },
  { label: '·', text: '\\cdot ' },
  { label: '+', text: '+' },
  { label: '−', text: '-' },
  { label: '√', text: '\\sqrt{}', back: 1 },
];

const SHEET_CHIPS: Chip[] = [
  { label: '=', text: '=' },
  { label: '(', text: '(' },
  { label: ')', text: ')' },
  { label: ',', text: ',' },
  { label: ':', text: ':' },
  { label: '$', text: '$' },
  { label: '+', text: '+' },
  { label: '−', text: '-' },
  { label: '×', text: '*' },
  { label: '÷', text: '/' },
  { label: '^', text: '^' },
  ...SHEET_FUNCTION_HINT.split(' ').map((f) => ({ label: f, text: `${f}(` })),
];

function chipsFor(q: Question): Chip[] {
  if (q.type === 'latex') {
    const syms = Object.keys(q.symbols ?? {})
      .sort((a, b) => a.localeCompare(b)) // same order as the desktop list, so it can't hint at the answer
      .map((s) => ({ label: s, text: s.startsWith('\\') ? `${s} ` : s }));
    return [...syms, ...LATEX_CHIPS];
  }
  if (q.type === 'sheet') return SHEET_CHIPS;
  return [];
}

interface Props {
  q: Question;
  api: MutableRefObject<InputApi | null>;
  state: 'answering' | 'missed' | 'correct';
  onNext: () => void;
}

/** On-screen controls for phones: symbol chips plus skip / submit / next. Hidden on desktop. */
export function TouchBar({ q, api, state, onNext }: Props) {
  const chips = chipsFor(q);
  const showNegate = q.type === 'numeric';

  if (state === 'correct') return <div className="touchbar touch-only" />;

  if (state === 'missed') {
    return (
      <div className="touchbar touch-only">
        <div className="actions">
          <span />
          <button className="act primary" onPointerDown={hold} onMouseDown={hold} onClick={onNext}>
            next
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="touchbar touch-only">
      {chips.length > 0 && (
        <div className="chips" role="toolbar" aria-label="Insert symbol">
          {chips.map((c) => (
            <button key={c.label} className="chip" onPointerDown={hold} onMouseDown={hold} onClick={() => api.current?.insert(c.text, c.back)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="actions">
        <span className="left">
          <button className="act" onPointerDown={hold} onMouseDown={hold} onClick={() => api.current?.skip()}>
            skip
          </button>
          {showNegate && (
            <button className="act" aria-label="Flip sign" onPointerDown={hold} onMouseDown={hold} onClick={() => api.current?.negate?.()}>
              ±
            </button>
          )}
        </span>
        <button className="act primary" onPointerDown={hold} onMouseDown={hold} onClick={() => api.current?.submit()}>
          submit
        </button>
      </div>
    </div>
  );
}
