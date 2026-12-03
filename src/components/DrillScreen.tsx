import { useCallback, useEffect, useRef, useState } from 'react';
import type { Question } from '../data/schema';
import { formatValue, instantiate, type Instance } from '../engine/template';
import type { AnswerRecord, SessionConfig } from '../state/history';
import type { Response } from './inputs';
import { LatexInput } from './LatexInput';
import { NumericInput } from './NumericInput';
import { SheetInput } from './SheetInput';
import { RichText } from './Tex';

interface Props {
  pool: Question[];
  config: SessionConfig;
  onFinish: (answers: AnswerRecord[], durationMs: number) => void;
  onQuit: () => void;
}

type Feedback = { kind: 'ok' } | { kind: 'bad'; skipped: boolean; given: string } | null;

const DIFF = ['', 'easy', 'medium', 'hard'];

function pick(pool: Question[], lastId?: string): Question {
  const options = pool.length > 1 ? pool.filter((q) => q.id !== lastId) : pool;
  return options[Math.floor(Math.random() * options.length)];
}

function expectedText(inst: Instance): string {
  if (inst.q.type === 'latex') return `\\(${inst.q.answer}\\)`;
  return formatValue(inst.answer!, inst.q.format);
}

export function DrillScreen({ pool, config, onFinish, onQuit }: Props) {
  const [inst, setInst] = useState<Instance>(() => instantiate(pick(pool)));
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [now, setNow] = useState(() => Date.now());
  const startedAt = useRef(Date.now());
  const shownAt = useRef(Date.now());
  const finished = useRef(false);
  // key forces the input component to remount for each new question
  const [seq, setSeq] = useState(0);

  const elapsed = now - startedAt.current;
  const timeLeft = config.mode === 'time' ? Math.max(0, config.amount * 1000 - elapsed) : Infinity;

  const finish = useCallback(
    (list: AnswerRecord[]) => {
      if (finished.current) return;
      finished.current = true;
      onFinish(list, Date.now() - startedAt.current);
    },
    [onFinish],
  );

  // clock
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (config.mode === 'time' && timeLeft <= 0) finish(answers);
  }, [timeLeft, config.mode, answers, finish]);

  const next = useCallback(
    (list: AnswerRecord[]) => {
      if (config.mode === 'count' && list.length >= config.amount) {
        finish(list);
        return;
      }
      setInst((cur) => instantiate(pick(pool, cur.q.id)));
      setFeedback(null);
      setSeq((s) => s + 1);
      shownAt.current = Date.now();
    },
    [config, pool, finish],
  );

  const record = (r: Response, skipped: boolean) => {
    const rec: AnswerRecord = {
      qid: inst.q.id,
      type: inst.q.type,
      tags: inst.q.tags,
      correct: r.correct,
      skipped,
      ms: Date.now() - shownAt.current,
      prompt: inst.prompt,
      given: r.given,
      expected: expectedText(inst),
    };
    const list = [...answers, rec];
    setAnswers(list);
    return list;
  };

  const onAnswer = (r: Response) => {
    const list = record(r, false);
    if (r.correct) {
      setFeedback({ kind: 'ok' });
      setTimeout(() => next(list), 380);
    } else {
      setFeedback({ kind: 'bad', skipped: false, given: r.given });
    }
  };

  const onSkip = (given: string) => {
    record({ correct: false, given }, true);
    setFeedback({ kind: 'bad', skipped: true, given });
  };

  // global keys: esc ends; enter continues after a miss
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (answers.length) finish(answers);
        else onQuit();
      } else if (e.key === 'Enter' && feedback?.kind === 'bad') {
        e.preventDefault();
        next(answers);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [answers, feedback, finish, next, onQuit]);

  const correct = answers.filter((a) => a.correct).length;
  let streak = 0;
  for (let i = answers.length - 1; i >= 0 && answers[i].correct; i--) streak++;

  const InputComp = inst.q.type === 'sheet' ? SheetInput : inst.q.type === 'latex' ? LatexInput : NumericInput;
  const flash = feedback?.kind === 'ok' ? 'flash-ok' : feedback?.kind === 'bad' ? 'flash-bad' : '';

  return (
    <main className={`drill ${flash}`}>
      <div className="live" aria-live="off">
        <span>
          <span className="big">
            {config.mode === 'time' ? Math.ceil(timeLeft / 1000) : `${Math.min(answers.length + (feedback ? 0 : 1), config.amount)}/${config.amount}`}
          </span>
        </span>
        <span>{answers.length ? `${Math.round((correct / answers.length) * 100)}% acc` : '— acc'}</span>
        <span>{streak > 1 ? `${streak} streak` : ''}</span>
      </div>

      <div className="prompt">
        <RichText text={inst.prompt} />
      </div>

      <InputComp key={seq} inst={inst} locked={!!feedback} onAnswer={onAnswer} onSkip={onSkip} />

      <div className="feedback" aria-live="polite">
        {feedback?.kind === 'ok' && <span className="ok">✓ correct</span>}
        {feedback?.kind === 'bad' && (
          <>
            <span className="bad">{feedback.skipped ? '↷ skipped' : '✗ not quite'}</span>
            <span> · answer </span>
            <span className="ok">
              <RichText text={expectedText(inst)} />
            </span>
            {inst.explain && (
              <div className="explain">
                <RichText text={inst.explain} />
              </div>
            )}
            <div className="hint">
              <kbd>enter</kbd> next
            </div>
          </>
        )}
      </div>

      <div className="meta">
        <span>{inst.q.tags.join(' · ')}</span>
        <span>{DIFF[inst.q.difficulty]}</span>
      </div>
    </main>
  );
}
