import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { latexEquivalent, parseLatex } from '../engine/latex';
import { latexPlaceholder } from '../engine/placeholder';
import { spliceAt, type InputProps } from './inputs';
import { texToHtml } from './texHtml';

export function LatexInput({ inst, locked, onAnswer, onSkip, api }: InputProps) {
  const [value, setValue] = useState('');
  const [tried, setTried] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);

  // after a chip inserts text, put the caret where the chip asked (e.g. inside \frac{|}{})
  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return;
    ref.current.focus();
    ref.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);
  const symbols = inst.q.symbols ?? {};
  // sorted so the list's order can't hint at where each symbol goes in the answer
  const names = Object.keys(symbols).sort((a, b) => a.localeCompare(b));
  const example = useMemo(() => latexPlaceholder(inst.q), [inst.q]);

  useEffect(() => {
    if (!locked) ref.current?.focus();
  }, [locked]);

  // grow the box downward so a long formula is always fully visible
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  // inline mode (with \displaystyle) lets a long formula wrap at + − = instead of running off screen
  const preview = useMemo(() => (value.trim() ? texToHtml(`\\displaystyle ${value}`) : null), [value]);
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

  api.current = {
    submit,
    skip: () => onSkip(value.trim()),
    insert: (text, back) => {
      const { next, caret: pos } = spliceAt(ref.current, value, text, back);
      caret.current = pos;
      setValue(next);
      setTried(false);
    },
  };

  return (
    <div className="sheet-wrap">
      <div className="latex-box">
        <textarea
          ref={ref}
          rows={1}
          wrap="soft"
          value={value}
          readOnly={locked}
          enterKeyHint="go"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="LaTeX formula"
          placeholder={example && `e.g. ${example}`}
          onChange={(e) => {
            setValue(e.target.value.replace(/\n/g, ' '));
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
      <div className="symbols desk-only">
        symbols:{' '}
        {names.map((n) => (
          <code key={n}>{n}</code>
        ))}
      </div>
      {parseError && (tried || value.length > 3) && <div className="error-text">{parseError}</div>}
    </div>
  );
}
