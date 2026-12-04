import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { parseNumericInput, withinTolerance } from '../engine/grade';
import { numericPlaceholder } from '../engine/placeholder';
import { spliceAt, type InputProps } from './inputs';

const UNITS: Record<string, string> = { pct: '%', money: '$', years: 'yrs', ratio: '×', number: '' };

export function NumericInput({ inst, locked, onAnswer, onSkip, api }: InputProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  // after a chip inserts text, put the caret where the chip asked (e.g. inside \frac{|}{})
  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return;
    ref.current.focus();
    ref.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);
  const format = inst.q.format ?? 'number';

  useEffect(() => {
    if (!locked) ref.current?.focus();
  }, [locked]);

  const submit = () => {
    const v = parseNumericInput(value, format);
    if (v === null) {
      setError(value.trim() ? "couldn't read that number" : '');
      return;
    }
    const a = inst.answer!;
    const ok = withinTolerance(v, a, format, inst.q.tolerance) || (!!inst.q.ignoreSign && withinTolerance(-v, a, format, inst.q.tolerance));
    onAnswer({ correct: ok, given: value.trim() });
  };

  api.current = {
    submit,
    skip: () => onSkip(value.trim()),
    insert: (text, back) => {
      const { next, caret: pos } = spliceAt(ref.current, value, text, back);
      caret.current = pos;
      setValue(next);
      setError('');
    },
    negate: () => {
      const t = value.trimStart();
      setValue(t.startsWith('-') ? t.slice(1) : `-${t}`);
      setError('');
      ref.current?.focus();
    },
  };

  return (
    <div>
      <div className="answer-row">
        {format === 'money' && <span className="unit">$</span>}
        <input
          ref={ref}
          value={value}
          readOnly={locked}
          inputMode="decimal"
          enterKeyHint="go"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Your answer"
          placeholder={numericPlaceholder(inst.answer, format, inst.q.tolerance, inst.q.ignoreSign)}
          onChange={(e) => {
            setValue(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            if (locked) return;
            if (e.key === 'Enter') e.stopPropagation(); // keep the global "enter = next" handler from seeing this same keypress
            if (e.key === 'Enter' && e.shiftKey) {
              e.preventDefault();
              onSkip(value.trim());
            } else if (e.key === 'Enter') {
              e.preventDefault();
              submit();
            }
          }}
        />
        {format !== 'money' && UNITS[format] && <span className="unit">{UNITS[format]}</span>}
      </div>
      {error && <div className="error-text">{error}</div>}
    </div>
  );
}
