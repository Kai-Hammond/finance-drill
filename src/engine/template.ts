import type { AnswerFormat, Question, VarSpec } from '../data/schema';
import { evalNumber } from './expr';

export interface Instance {
  q: Question;
  vars: Record<string, number>;
  prompt: string;
  explain?: string;
  /** numeric / sheet: the correct value. */
  answer?: number;
  /** sheet: pre-filled cells with placeholders resolved. */
  cells?: Record<string, string>;
}

function sample(spec: VarSpec): number {
  if ('choices' in spec) return spec.choices[Math.floor(Math.random() * spec.choices.length)];
  const step = spec.step ?? 1;
  const n = Math.floor((spec.max - spec.min) / step + 1e-9);
  const v = spec.min + step * Math.floor(Math.random() * (n + 1));
  // trim float noise like 0.07500000001
  return Number(v.toFixed(10));
}

export function formatValue(v: number, fmt: AnswerFormat | string = 'number'): string {
  if (!Number.isFinite(v)) return '—';
  switch (fmt) {
    case 'money': {
      const s = Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 });
      return (v < 0 ? '-$' : '$') + s;
    }
    case 'pct':
      return `${trim(v * 100, 2)}%`;
    case 'years':
      return `${trim(v, 2)} yrs`;
    case 'ratio':
      return trim(v, 3);
    case 'int':
      return Math.round(v).toLocaleString('en-US');
    default:
      return Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : trim(v, 4);
  }
}

function trim(v: number, dp: number): string {
  return String(Number(v.toFixed(dp)));
}

/** Replace {{expr}} / {{expr|fmt}} with evaluated, formatted values. */
export function fill(text: string, vars: Record<string, number>, raw = false): string {
  return text.replace(/\{\{(.+?)(?:\|([a-z]+))?\}\}/g, (_, expr: string, fmt?: string) => {
    const v = evalNumber(expr, { vars });
    if (raw) return String(Number(v.toFixed(10)));
    return formatValue(v, fmt ?? 'number');
  });
}

export function instantiate(q: Question): Instance {
  // Resample a few times if the drawn numbers produce an invalid answer (e.g. no IRR).
  for (let attempt = 0; attempt < 25; attempt++) {
    const vars: Record<string, number> = {};
    for (const [k, spec] of Object.entries(q.vars ?? {})) vars[k] = sample(spec);
    for (const [k, expr] of Object.entries(q.derived ?? {})) vars[k] = evalNumber(expr, { vars });

    let answer: number | undefined;
    if (q.type === 'numeric' || q.type === 'sheet') {
      answer = evalNumber(q.answer, { vars });
      if (!Number.isFinite(answer)) continue;
    }
    const cells = q.sheet
      ? Object.fromEntries(Object.entries(q.sheet.cells).map(([ref, v]) => [ref.toUpperCase(), fill(v, vars, true)]))
      : undefined;
    return {
      q,
      vars,
      prompt: fill(q.prompt, vars),
      explain: q.explain ? fill(q.explain, vars) : undefined,
      answer,
      cells,
    };
  }
  throw new Error(`Question ${q.id}: could not draw valid numbers`);
}
