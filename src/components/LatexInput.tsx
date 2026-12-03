import { useEffect, useMemo, useRef, useState } from 'react';
import { latexEquivalent, parseLatex } from '../engine/latex';
import type { InputProps } from './inputs';
import { texToHtml } from './texHtml';

export function LatexInput({ inst, locked, onAnswer, onSkip }: InputProps) {
  const [value, setValue] = useState('');
  const [tried, setTried] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const symbols = inst.q.symbols ?? {};
  const names = Object.keys(symbols);

  useEffect(() => {
    if (!locked) ref.current?.focus();
  }, [locked]);

  const preview = useMemo(() => (value.trim() ? texToHtml(value, true) : null), [value]);
  const parseError = useMemo(() => {
    if (!value.trim()) return '';
    try {
      parseLatex(value, names);
      return '';
    } catch (e) {
      return (e as Error).message;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, inst]);

  const submit = () => {
    setTried(true);
    if (!value.trim() || parseError) return;
    let ok = false;
    try {
      ok = latexEquivalent(value, inst.q.answer, symbols);
    } catch {
      ok = false;
    }
    onAnswer({ correct: ok, given: value.trim() });
  };

  return (
    <div className="sheet-wrap">
      <div className="latex-box">
        <input
          ref={ref}
          value={value}
          readOnly={locked}
          autoComplete="off"
          spellCheck={false}
          aria-label="LaTeX formula"
          placeholder="\frac{C_1}{r-g}"
          onChange={(e) => {
            setValue(e.target.value);
            setTried(false);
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
      </div>
      {preview ? (
        <div className="latex-preview" dangerouslySetInnerHTML={{ __html: preview }} />
      ) : (
        <div className="latex-preview empty">{value.trim() ? 'incomplete latex…' : 'live preview'}</div>
      )}
      <div className="symbols">
        symbols:{' '}
        {names.map((n) => (
          <code key={n}>{n}</code>
        ))}
      </div>
      {parseError && (tried || value.length > 3) && <div className="error-text">{parseError}</div>}
    </div>
  );
}
