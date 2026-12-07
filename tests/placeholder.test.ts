import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BankFile } from '../src/data/schema';
import { instantiate } from '../src/engine/template';
import { latexEquivalent } from '../src/engine/latex';
import { parseNumericInput, withinTolerance } from '../src/engine/grade';
import { shortMatches } from '../src/engine/text';
import { LATEX_EXAMPLES, latexPlaceholder, numericPlaceholder, shortPlaceholder } from '../src/engine/placeholder';

const safeEquivalent = (a: string, b: string, s: Record<string, [number, number]>) => {
  try {
    return latexEquivalent(a, b, s);
  } catch {
    return false;
  }
};

describe('answer box examples are never the answer', () => {
  it('never uses a finance formula, which would be the answer to some other card', () => {
    for (const ex of LATEX_EXAMPLES) expect(ex).not.toMatch(/C_|r\s*-\s*g|1\s*\+\s*r|r_|\\beta|NPV/);
    const perpetuity = { answer: '\\frac{C_1}{r-g}', symbols: { C_1: [1, 100], r: [0.1, 0.2], g: [0, 0.05] } as Record<string, [number, number]> };
    expect(latexPlaceholder(perpetuity)).toBe(LATEX_EXAMPLES[0]);
  });
  it('skips an example that is equivalent to the answer', () => {
    const syms = { a: [1, 9], b: [1, 9], x: [1, 9] } as Record<string, [number, number]>;
    expect(latexPlaceholder({ answer: 'x^2 + a/b', symbols: syms })).toBe(LATEX_EXAMPLES[1]);
  });
  it('skips 12.34 when the percent answer is 12.34%', () => {
    expect(numericPlaceholder(0.1234, 'pct')).toBe('45.67');
    expect(numericPlaceholder(0.08, 'pct')).toBe('12.34');
    expect(numericPlaceholder(-0.1234, 'pct', undefined, true)).toBe('45.67');
  });
  it('skips "term" when the term is the answer', () => {
    expect(shortPlaceholder({ answer: 'Term', accept: [] })).toBe('answer');
    expect(shortPlaceholder({ answer: 'carry', accept: [] })).toBe('term');
  });

  const dir = join(__dirname, '..', 'bank');
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const bank = JSON.parse(readFileSync(join(dir, f), 'utf8')) as BankFile;
    it(`${f}: no example matches any answer`, () => {
      for (const q of bank.questions) {
        if (q.type === 'latex') {
          const ex = latexPlaceholder(q);
          if (ex) expect(safeEquivalent(ex, q.answer, q.symbols ?? {}), q.id).toBe(false);
        } else if (q.type === 'short') {
          expect(shortMatches(shortPlaceholder(q), q.answer, q.accept), q.id).toBe(false);
        } else if (q.type === 'numeric' && q.format === 'pct') {
          for (let k = 0; k < 20; k++) {
            const inst = instantiate(q);
            const ex = numericPlaceholder(inst.answer, 'pct', q.tolerance, q.ignoreSign);
            const v = ex ? parseNumericInput(ex, 'pct') : null;
            if (v !== null) expect(withinTolerance(v, inst.answer!, 'pct', q.tolerance), q.id).toBe(false);
          }
        }
      }
    });
  }
});
