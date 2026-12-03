/**
 * Sheet questions are graded on the computed value of the answer cell, not on
 * the formula text. These tests fill the same sheet several different ways
 * (built-in function, manual discounting, helper columns) and check each one
 * grades as correct.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BankFile, Question } from '../src/data/schema';
import { withinTolerance } from '../src/engine/grade';
import { evaluateGrid, type Grid } from '../src/engine/sheet';
import { instantiate } from '../src/engine/template';

const bank = JSON.parse(readFileSync(join(__dirname, '..', 'bank', 'corporate-finance.json'), 'utf8')) as BankFile;
const byId = (id: string) => bank.questions.find((q) => q.id === id) as Question;

function grade(q: Question, extra: Grid, reps = 50) {
  for (let i = 0; i < reps; i++) {
    const inst = instantiate(q);
    const v = evaluateGrid({ ...inst.cells, ...extra })[q.sheet!.answerCell];
    expect(v.kind).toBe('num');
    const val = (v as { value: number }).value;
    const ok =
      withinTolerance(val, inst.answer!, q.format, q.tolerance) ||
      (!!q.ignoreSign && withinTolerance(-val, inst.answer!, q.format, q.tolerance));
    expect(ok).toBe(true);
  }
}

describe('NPV sheet: many correct methods', () => {
  const q = byId('cb-sheet-npv');
  it('built-in NPV plus year 0', () => grade(q, { B10: '=NPV(B1, B5:B9) + B4' }));
  it('NPV with the year-0 cell first in the argument list order swapped', () => grade(q, { B10: '=B4 + NPV(B1, B5, B6, B7, B8, B9)' }));
  it('discounting each flow by hand', () =>
    grade(q, { B10: '=B4 + B5/(1+B1)^1 + B6/(1+B1)^2 + B7/(1+B1)^3 + B8/(1+B1)^4 + B9/(1+B1)^5' }));
  it('helper column of PVs, then SUM', () =>
    grade(q, {
      C4: '=B4/(1+$B$1)^A4', // absolute refs work like Excel
      C5: '=B5/(1+B1)^A5',
      C6: '=B6/(1+B1)^A6',
      C7: '=B7/(1+B1)^A7',
      C8: '=B8/(1+B1)^A8',
      C9: '=B9/(1+B1)^A9',
      B10: '=SUM(C4:C9)',
    }));
  it('using PV() per cash flow', () => grade(q, { B10: '=B4 - PV(B1,1,0,B5) - PV(B1,2,0,B6) - PV(B1,3,0,B7) - PV(B1,4,0,B8) - PV(B1,5,0,B9)' }));
  it('rejects the classic mistake of including year 0 inside NPV()', () => {
    const inst = instantiate(q);
    const v = evaluateGrid({ ...inst.cells, B10: '=NPV(B1, B4:B9)' }).B10 as { value: number };
    expect(withinTolerance(v.value, inst.answer!, q.format)).toBe(false);
  });
});

describe('IRR / MIRR / PMT sheets: alternative methods', () => {
  it('IRR via function or with a guess', () => {
    grade(byId('cb-sheet-irr'), { B9: '=IRR(B3:B8)' });
    grade(byId('cb-sheet-irr'), { B9: '=IRR(B3:B8, 0.2)' });
  });
  it('MIRR via function or by hand', () => {
    grade(byId('cb-sheet-mirr'), { B10: '=MIRR(B5:B9, B1, B2)' });
    // by hand: FV of positive flows at reinvest rate, PV of negatives at finance rate
    grade(byId('cb-sheet-mirr'), {
      C6: '=MAX(B6,0)*(1+B2)^3',
      C7: '=MAX(B7,0)*(1+B2)^2',
      C8: '=MAX(B8,0)*(1+B2)^1',
      C9: '=MAX(B9,0)',
      D5: '=MIN(B5,0)',
      D6: '=MIN(B6,0)/(1+B1)^1',
      B10: '=(SUM(C6:C9)/-SUM(D5:D6))^(1/4)-1',
    });
  });
  it('PMT: either sign, or the annuity formula', () => {
    const q = byId('cb-sheet-pmt');
    grade(q, { B4: '=PMT(B2, B3, B1)' });
    grade(q, { B4: '=-PMT(B2, B3, B1)' });
    grade(q, { B4: '=B1*B2/(1-(1+B2)^-B3)' });
  });
});

describe('discounted payback sheet: helper columns', () => {
  it('cumulative PV columns then interpolation', () => {
    const q = byId('cb-sheet-dpayback');
    for (let i = 0; i < 50; i++) {
      const inst = instantiate(q);
      const g: Grid = { ...inst.cells };
      for (let r = 3; r <= 8; r++) {
        g[`C${r}`] = `=B${r}/(1+B1)^A${r}`;
        g[`D${r}`] = r === 3 ? '=C3' : `=D${r - 1}+C${r}`;
      }
      // find the crossover row the way a person would, then write the formula for it
      const vals = evaluateGrid(g);
      let row = 4;
      while (row <= 8 && (vals[`D${row}`] as { value: number }).value < 0) row++;
      g.B10 = `=A${row - 1} + -D${row - 1}/C${row}`;
      const v = evaluateGrid(g).B10 as { value: number };
      expect(withinTolerance(v.value, inst.answer!, q.format)).toBe(true);
    }
  });
});
