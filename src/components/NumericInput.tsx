import { useEffect, useRef, useState } from 'react';
import { parseNumericInput, withinTolerance } from '../engine/grade';
import type { InputProps } from './inputs';

const UNITS: Record<string, string> = { pct: '%', money: '$', years: 'yrs', ratio: '×', number: '' };

export function NumericInput({ inst, locked, onAnswer, onSkip }: InputProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const ref = useRef<HTMLInputElement>(null);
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

  return (
    <div>
      <div className="answer-row">
        {format === 'money' && <span className="unit">$</span>}
        <input
          ref={ref}
          value={value}
          readOnly={locked}
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          aria-label="Your answer"
          placeholder={format === 'pct' ? '12.34' : ''}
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
