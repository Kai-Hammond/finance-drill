/**
 * Placeholder text for the answer boxes. These are the same for every question and only show
 * the input syntax, so they can never give away a question's answer. tests/no-leak.test.ts
 * checks that none of them matches an answer in the bank.
 */
export const PLACEHOLDERS = {
  latex: 'e.g. \\frac{a}{b} + x^{2}',
  numeric: 'number',
  pct: 'percent, e.g. 7.5',
  short: 'term',
  written: 'explain in a few sentences…',
} as const;
