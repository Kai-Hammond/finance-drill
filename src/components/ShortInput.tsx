import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shortMatches } from '../engine/text';
import { shortPlaceholder } from '../engine/placeholder';
import { spliceAt, type InputProps } from './inputs';

/** A word or short phrase, graded in the browser against `answer` + `accept` (no AI). */
export function ShortInput({ inst, locked, onAnswer, onSkip, api }: InputProps) {
  const [value, setValue] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return;
    ref.current.focus();
    ref.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);

  useEffect(() => {
    if (!locked) ref.current?.focus();
  }, [locked]);

  const submit = () => {
    if (!value.trim()) return;
    onAnswer({ correct: shortMatches(value, inst.q.answer, inst.q.accept), given: value.trim() });
  };

  api.current = {
    submit,
    skip: () => onSkip(value.trim()),
    insert: (text, back) => {
      const { next, caret: pos } = spliceAt(ref.current, value, text, back);
      caret.current = pos;
      setValue(next);
    },
  };

  return (
    <div className="answer-row text-row">
      <input
        ref={ref}
        value={value}
        readOnly={locked}
        enterKeyHint="go"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label="Your answer"
        placeholder={shortPlaceholder(inst.q)}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (locked) return;
          if (e.key === 'Enter') e.stopPropagation();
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
  );
}
