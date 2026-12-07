import type { AnswerFormat, Question, Tolerance } from '../data/schema';
import { parseNumericInput, withinTolerance } from './grade';
import { latexEquivalent } from './latex';
import { shortMatches } from './text';

/**
 * Placeholder examples for the answer boxes. They show the expected shape of an
 * answer, but must never be (or be equivalent to) the answer itself, so each
 * picker skips any example that would be graded correct for the question.
 */
// Syntax-only on purpose: a real finance formula here would be the answer to some other card.
export const LATEX_EXAMPLES = ['\\frac{a}{b} + x^{2}', '\\sqrt{a}\\cdot b'];
export const PCT_EXAMPLES = ['12.34', '45.67', '8.91'];
export const SHORT_EXAMPLES = ['term', 'answer'];

const squash = (s: string) => s.replace(/\\[,;! ]|\s+/g, '');

function latexMatches(example: string, answer: string, symbols: Question['symbols']): boolean {
  if (squash(example) === squash(answer)) return true;
  try {
    return latexEquivalent(example, answer, symbols ?? {});
  } catch {
    return false; // the example doesn't even parse with this question's symbols, so it can't be the answer
  }
}

export function latexPlaceholder(q: Pick<Question, 'answer' | 'symbols'>): string {
  return LATEX_EXAMPLES.find((ex) => !latexMatches(ex, q.answer, q.symbols)) ?? '';
}

export function numericPlaceholder(answer: number | undefined, format: AnswerFormat, tol?: Tolerance, ignoreSign?: boolean): string {
  if (format !== 'pct') return '';
  if (answer === undefined || !Number.isFinite(answer)) return PCT_EXAMPLES[0];
  return (
    PCT_EXAMPLES.find((ex) => {
      const v = parseNumericInput(ex, format);
      if (v === null) return false;
      return !(withinTolerance(v, answer, format, tol) || (!!ignoreSign && withinTolerance(-v, answer, format, tol)));
    }) ?? ''
  );
}

export function shortPlaceholder(q: Pick<Question, 'answer' | 'accept'>): string {
  return SHORT_EXAMPLES.find((ex) => !shortMatches(ex, q.answer, q.accept)) ?? '';
}
