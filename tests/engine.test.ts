import { describe, expect, it } from 'vitest';
import { evalNumber } from '../src/engine/expr';
import { latexEquivalent, parseLatex } from '../src/engine/latex';
import { evaluateGrid } from '../src/engine/sheet';
import { parseNumericInput, withinTolerance } from '../src/engine/grade';

describe('expression engine', () => {
  it('respects precedence, unary minus and powers', () => {
    expect(evalNumber('2+3*4^2')).toBe(50);
    expect(evalNumber('-2^2')).toBe(-4);
    expect(evalNumber('(1+0.1)^-2')).toBeCloseTo(1 / 1.21, 12);
    expect(evalNumber('10%')).toBeCloseTo(0.1, 12);
  });
  it('supports array constants and variables', () => {
    expect(evalNumber('IRR({-100, 0, 0, 133.1})')).toBeCloseTo(0.1, 8);
    expect(evalNumber('C0*r', { vars: { C0: 200, r: 0.05 } })).toBe(10);
  });
});

describe('spreadsheet', () => {
  it('evaluates refs, ranges and finance functions', () => {
    const v = evaluateGrid({ A1: '0.1', A2: '-1000', A3: '500', A4: '600', B1: '=NPV(A1, A3:A4) + A2', B2: '=IRR(A2:A4)' });
    expect(v.B1).toMatchObject({ kind: 'num' });
    expect((v.B1 as { value: number }).value).toBeCloseTo(-49.587, 3);
    expect((v.B2 as { value: number }).value).toBeCloseTo(0.0639, 3);
  });
  it('accepts absolute refs', () => {
    const v = evaluateGrid({ A1: '2', B1: '=$A$1*A$1+$A1' });
    expect((v.B1 as { value: number }).value).toBe(6);
  });
  it('flags circular references', () => {
    const v = evaluateGrid({ A1: '=B1', B1: '=A1' });
    expect(v.A1.kind).toBe('error');
  });
});

describe('latex grading', () => {
  const growing = { C_1: [50, 150], r: [0.08, 0.15], g: [0, 0.05] } as Record<string, [number, number]>;
  it('accepts equivalent forms', () => {
    expect(latexEquivalent('\\frac{C_1}{r-g}', '\\frac{C_1}{r-g}', growing)).toBe(true);
    expect(latexEquivalent('PV = C_{1}\\cdot\\frac{1}{r - g}', '\\frac{C_1}{r-g}', growing)).toBe(true);
    expect(latexEquivalent('C_1 (r-g)^{-1}', '\\frac{C_1}{r-g}', growing)).toBe(true);
  });
  it('rejects wrong formulas', () => {
    expect(latexEquivalent('\\frac{C_1}{r+g}', '\\frac{C_1}{r-g}', growing)).toBe(false);
  });
  it('parses annuity and Greek symbols', () => {
    const ann = { C: [50, 150], r: [0.02, 0.15], n: [2, 30] } as Record<string, [number, number]>;
    expect(latexEquivalent('C\\cdot\\frac{1-(1+r)^{-n}}{r}', '\\frac{C}{r}\\left(1-\\frac{1}{(1+r)^{n}}\\right)', ann)).toBe(true);
    expect(() => parseLatex('r_f+\\beta(r_m-r_f)', ['r_f', 'r_m', '\\beta'])).not.toThrow();
  });
  it('reports unknown symbols', () => {
    expect(() => parseLatex('x+1', ['r'])).toThrow(/Unknown symbol/);
  });
});

describe('numeric input', () => {
  it('reads percents, money and suffixes', () => {
    expect(parseNumericInput('12.5', 'pct')).toBeCloseTo(0.125, 12);
    expect(parseNumericInput('12.5%', 'pct')).toBeCloseTo(0.125, 12);
    expect(parseNumericInput('$1,250')).toBe(1250);
    expect(parseNumericInput('-3.2k', 'money')).toBe(-3200);
    expect(parseNumericInput('2.4 yrs', 'years')).toBe(2.4);
    expect(parseNumericInput('abc')).toBeNull();
  });
  it('grades with tolerance', () => {
    expect(withinTolerance(0.1255, 0.125, 'pct')).toBe(true);
    expect(withinTolerance(0.127, 0.125, 'pct')).toBe(false);
  });
});
