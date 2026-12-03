import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { withinTolerance } from '../engine/grade';
import { evaluateGrid, refOf, colName, type CellValue, type Grid } from '../engine/sheet';
import { SHEET_FUNCTION_HINT } from '../engine/functions';
import { spliceAt, type InputProps } from './inputs';

function show(v: CellValue | undefined, raw: string): string {
  if (!v) return raw;
  switch (v.kind) {
    case 'num':
      return raw.trim().startsWith('=') ? Number(v.value.toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 }) : raw;
    case 'error':
      return '#ERR';
    default:
      return raw;
  }
}

export function SheetInput({ inst, locked, onAnswer, onSkip, api }: InputProps) {
  const spec = inst.q.sheet!;
  const given = inst.cells ?? {};
  const [grid, setGrid] = useState<Grid>(() => ({ ...given }));
  const [focus, setFocus] = useState(spec.answerCell);
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const caret = useRef<{ ref: string; pos: number } | null>(null);

  useLayoutEffect(() => {
    const c = caret.current;
    const el = c && refs.current[c.ref];
    if (!c || !el) return;
    el.focus();
    el.setSelectionRange(c.pos, c.pos);
    caret.current = null;
  }, [grid]);

  const values = useMemo(() => evaluateGrid(grid), [grid]);

  useEffect(() => {
    if (!locked) refs.current[spec.answerCell]?.focus();
  }, [locked, spec.answerCell]);

  const move = (c: number, r: number) => {
    if (c < 0 || r < 0 || c >= spec.cols || r >= spec.rows) return;
    refs.current[refOf(c, r)]?.focus();
  };

  const submit = () => {
    const v = values[spec.answerCell];
    if (!v || v.kind !== 'num') return;
    const a = inst.answer!;
    const fmt = inst.q.format ?? 'number';
    const ok = withinTolerance(v.value, a, fmt, inst.q.tolerance) || (!!inst.q.ignoreSign && withinTolerance(-v.value, a, fmt, inst.q.tolerance));
    onAnswer({ correct: ok, given: `${grid[spec.answerCell] ?? ''} → ${show(v, grid[spec.answerCell] ?? '')}` });
  };

  api.current = {
    submit,
    skip: () => onSkip(grid[spec.answerCell] ?? ''),
    insert: (text, back) => {
      // given cells are read-only; type into the answer cell instead
      const target = focus in given ? spec.answerCell : focus;
      const { next, caret: pos } = spliceAt(refs.current[target], grid[target] ?? '', text, back);
      caret.current = { ref: target, pos };
      setGrid((g) => ({ ...g, [target]: next }));
      if (target !== focus) setFocus(target);
    },
  };

  const focused = values[focus];

  return (
    <div className="sheet-wrap">
      <div className="formula-bar">
        <span className="ref">{focus}</span>
        <span>{grid[focus] ?? ''}</span>
        {focused?.kind === 'num' && (grid[focus] ?? '').startsWith('=') && <span>= {Number(focused.value.toFixed(6))}</span>}
        {focused?.kind === 'error' && <span className="error-text">{focused.message}</span>}
      </div>
      <div className="sheet-scroll">
      <table className="sheet" role="grid">
        <thead>
          <tr>
            <th />
            {Array.from({ length: spec.cols }, (_, c) => (
              <th key={c}>{colName(c)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: spec.rows }, (_, r) => (
            <tr key={r}>
              <th>{r + 1}</th>
              {Array.from({ length: spec.cols }, (_, c) => {
                const ref = refOf(c, r);
                const raw = grid[ref] ?? '';
                const isGiven = ref in given;
                const v = values[ref];
                const cls = [
                  isGiven ? 'given' : '',
                  v?.kind === 'text' ? 'text' : '',
                  v?.kind === 'error' ? 'err' : '',
                  ref === spec.answerCell ? 'target' : '',
                ].join(' ');
                return (
                  <td key={c} className={cls}>
                    <input
                      ref={(el) => {
                        refs.current[ref] = el;
                      }}
                      value={focus === ref && !isGiven ? raw : show(v, raw)}
                      readOnly={isGiven || locked}
                      aria-label={ref}
                      spellCheck={false}
                      enterKeyHint={ref === spec.answerCell ? 'go' : 'next'}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      onFocus={() => setFocus(ref)}
                      onChange={(e) => setGrid((g) => ({ ...g, [ref]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (locked) return;
                        if (e.key === 'Enter') e.stopPropagation(); // keep the global "enter = next" handler from seeing this same keypress
                        const el = e.currentTarget;
                        if (e.key === 'Enter' && e.shiftKey) {
                          e.preventDefault();
                          onSkip(grid[spec.answerCell] ?? '');
                        } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || ref === spec.answerCell)) {
                          e.preventDefault();
                          submit();
                        } else if (e.key === 'Enter' || e.key === 'ArrowDown') {
                          e.preventDefault();
                          move(c, r + 1);
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          move(c, r - 1);
                        } else if (e.key === 'ArrowLeft' && (el.readOnly || el.selectionStart === 0)) {
                          e.preventDefault();
                          move(c - 1, r);
                        } else if (e.key === 'ArrowRight' && (el.readOnly || el.selectionEnd === el.value.length)) {
                          e.preventDefault();
                          move(c + 1, r);
                        }
                      }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <div className="symbols desk-only">
        formulas start with = · {SHEET_FUNCTION_HINT} · <kbd>enter</kbd> in the green cell submits
      </div>
    </div>
  );
}
