import type { AnswerFormat, Tolerance } from '../data/schema';
import { evalNumber } from './expr';

const DEFAULT_TOL: Record<AnswerFormat, Tolerance> = {
  money: { abs: 1, rel: 0.001 },
  pct: { abs: 0.0006 }, // ±0.06 percentage points
  years: { abs: 0.02 },
  ratio: { abs: 0.006 },
  number: { rel: 0.002, abs: 0.001 },
};

export function withinTolerance(user: number, answer: number, format: AnswerFormat = 'number', tol?: Tolerance): boolean {
  const t = tol ?? DEFAULT_TOL[format];
  const diff = Math.abs(user - answer);
  const abs = t.abs ?? 0;
  const rel = (t.rel ?? 0) * Math.abs(answer);
  return diff <= Math.max(abs, rel) + 1e-12;
}

/**
 * Parse what the user typed in a numeric box. Accepts 12.5, 12.5%, $1,250,
 * -3.2k, 1.2m, and simple arithmetic like 1250/1.1. For pct questions a bare
 * number is read as percent (12.5 → 0.125).
 */
export function parseNumericInput(raw: string, format: AnswerFormat = 'number'): number | null {
  let s = raw.trim().toLowerCase().replace(/[$,\s]/g, '');
  if (!s) return null;
  let mult = 1;
  if (format === 'years') s = s.replace(/(yrs?|years?)$/, '');
  const suffix = /([km])$/.exec(s);
  if (suffix && !/[a-z]{2,}$/.test(s)) {
    mult = suffix[1] === 'k' ? 1e3 : 1e6;
    s = s.slice(0, -1);
  }
  const hasPct = s.endsWith('%');
  if (hasPct) s = s.slice(0, -1);
  let v: number;
  try {
    v = evalNumber(s);
  } catch {
    return null;
  }
  if (!Number.isFinite(v)) return null;
  v *= mult;
  if (format === 'pct' || hasPct) v /= 100;
  return v;
}
