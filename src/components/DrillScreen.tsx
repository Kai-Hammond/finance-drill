import { useCallback, useEffect, useRef, useState } from 'react';
import type { Question } from '../data/schema';
import { formatValue, instantiate, type Instance } from '../engine/template';
import type { AnswerRecord, SessionConfig } from '../state/history';
import { keepKeyboard, type InputApi, type Response } from './inputs';
import { LatexInput } from './LatexInput';
import { NumericInput } from './NumericInput';
import { SheetInput } from './SheetInput';
import { ShortInput } from './ShortInput';
import { WrittenInput } from './WrittenInput';
import type { GradeResult } from '../engine/written';
import { RichText } from './Tex';
import { TouchBar } from './TouchBar';

interface Props {
  pool: Question[];
  config: SessionConfig;
  onFinish: (answers: AnswerRecord[], durationMs: number) => void;
  onQuit: () => void;
}

type Feedback = { kind: 'ok' } | { kind: 'bad'; skipped: boolean; given: string } | { kind: 'written'; grade: GradeResult } | null;

const VERDICT = { correct: '✓ correct', partial: '~ partly', incorrect: '✗ not quite' } as const;

const DIFF = ['', 'easy', 'medium', 'hard'];

function pick(pool: Question[], lastId?: string): Question {
  const options = pool.length > 1 ? pool.filter((q) => q.id !== lastId) : pool;
  return options[Math.floor(Math.random() * options.length)];
}

function expectedText(inst: Instance): string {
  if (inst.q.type === 'latex') return `\\(${inst.q.answer}\\)`;
  if (inst.q.type === 'short' || inst.q.type === 'written') return inst.q.answer;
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
  const api = useRef<InputApi | null>(null);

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

  // phones: pin the touch bar just above the on-screen keyboard
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty('--kb', `${kb}px`);
      root.toggleAttribute('data-kb-open', kb > 80);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      root.style.removeProperty('--kb');
      root.removeAttribute('data-kb-open');
    };
  }, []);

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
      // keep the phone keyboard open while the answer box is swapped out
      if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) keepKeyboard();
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
      ...(r.grade && { verdict: r.grade.verdict }),
    };
    const list = [...answers, rec];
    setAnswers(list);
    return list;
  };

  const onAnswer = (r: Response) => {
    const list = record(r, false);
    if (r.grade) {
      // written: always pause on the breakdown, even when correct
      setFeedback({ kind: 'written', grade: r.grade });
    } else if (r.correct) {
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
      } else if (e.key === 'Enter' && (feedback?.kind === 'bad' || feedback?.kind === 'written')) {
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

  const InputComp = { sheet: SheetInput, latex: LatexInput, short: ShortInput, written: WrittenInput, numeric: NumericInput }[inst.q.type];
  const verdict = feedback?.kind === 'written' ? feedback.grade.verdict : null;
  const flash =
    feedback?.kind === 'ok' || verdict === 'correct'
      ? 'flash-ok'
      : verdict === 'partial'
        ? 'flash-partial'
        : feedback?.kind === 'bad' || verdict === 'incorrect'
          ? 'flash-bad'
          : '';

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
        <button
          className="end touch-only"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => (answers.length ? finish(answers) : onQuit())}
        >
          end
        </button>
      </div>

      <div className="prompt">
        <RichText text={inst.prompt} />
      </div>

      <InputComp key={seq} inst={inst} locked={!!feedback} onAnswer={onAnswer} onSkip={onSkip} api={api} />

      <TouchBar
        q={inst.q}
        api={api}
        state={feedback?.kind === 'ok' ? 'correct' : feedback ? 'missed' : 'answering'}
        onNext={() => next(answers)}
      />

      <div className="feedback" aria-live="polite">
        {feedback?.kind === 'ok' && <span className="ok">✓ correct</span>}
        {feedback?.kind === 'written' && (
          <>
            <span className={feedback.grade.verdict === 'correct' ? 'ok' : feedback.grade.verdict === 'partial' ? 'warn' : 'bad'}>
              {VERDICT[feedback.grade.verdict]}
            </span>
            <span> · {feedback.grade.hits.filter(Boolean).length}/{feedback.grade.hits.length} key points</span>
            <ul className="keypoints">
              {(inst.q.keyPoints ?? []).map((k, i) => (
                <li key={i} className={feedback.grade.hits[i] ? 'hit' : 'miss'}>
                  <span className="mark">{feedback.grade.hits[i] ? '✓' : '·'}</span>
                  <RichText text={k} />
                </li>
              ))}
            </ul>
            {feedback.grade.note && <div className="explain note">{feedback.grade.note}</div>}
            {feedback.grade.verdict !== 'correct' && (
              <div className="explain model">
                <span className="label">model answer </span>
                <RichText text={inst.q.answer} />
              </div>
            )}
            {inst.explain && feedback.grade.verdict !== 'correct' && (
              <div className="explain">
                <RichText text={inst.explain} />
              </div>
            )}
            <div className="hint desk-only">
              <kbd>enter</kbd> next
            </div>
          </>
        )}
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
            <div className="hint desk-only">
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
