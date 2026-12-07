import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { preloadGis } from '../data/drive';
import { gradeWritten } from '../engine/gradeClient';
import { LIMITS } from '../engine/written';
import { spliceAt, type InputProps } from './inputs';
import { PLACEHOLDERS } from './placeholders';

/** A few sentences, graded by Gemini through /api/grade against the model answer and key points. */
export function WrittenInput({ inst, locked, onAnswer, onSkip, api }: InputProps) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true; // StrictMode remounts: re-arm after the dev-only cleanup
    preloadGis();
    return () => {
      alive.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return;
    ref.current.focus();
    ref.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);

  useEffect(() => {
    if (!locked) ref.current?.focus();
  }, [locked]);

  // grow downward as the answer gets longer
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const submit = async () => {
    if (busy || !value.trim()) return;
    setBusy(true);
    setError('');
    try {
      const grade = await gradeWritten(inst.q, inst.prompt, value.trim());
      if (alive.current) onAnswer({ correct: grade.verdict === 'correct', given: value.trim(), grade });
    } catch (e) {
      if (alive.current) setError(`${(e as Error).message} · enter to retry`);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  api.current = {
    submit: () => void submit(),
    skip: () => !busy && onSkip(value.trim()),
    insert: (text, back) => {
      const { next, caret: pos } = spliceAt(ref.current, value, text, back);
      caret.current = pos;
      setValue(next);
    },
  };

  const left = LIMITS.response - value.length;

  return (
    <div className="sheet-wrap">
      <div className={`latex-box written-box ${busy ? 'busy' : ''}`}>
        <textarea
          ref={ref}
          rows={2}
          wrap="soft"
          value={value}
          readOnly={locked || busy}
          maxLength={LIMITS.response}
          enterKeyHint="send"
          autoComplete="off"
          autoCapitalize="sentences"
          spellCheck
          aria-label="Your answer"
          placeholder={PLACEHOLDERS.written}
          onChange={(e) => {
            setValue(e.target.value.replace(/\n/g, ' '));
            setError('');
          }}
          onKeyDown={(e) => {
            if (locked) return;
            if (e.key === 'Enter') e.stopPropagation();
            if (e.key === 'Enter' && e.shiftKey) {
              e.preventDefault();
              if (!busy) onSkip(value.trim());
            } else if (e.key === 'Enter') {
              e.preventDefault();
              void submit();
            }
          }}
        />
      </div>
      <div className="written-status">
        {busy ? <span className="grading">grading…</span> : error ? <span className="error-text">{error}</span> : <span>ai graded</span>}
        {left < 300 && <span>{left}</span>}
      </div>
    </div>
  );
}
