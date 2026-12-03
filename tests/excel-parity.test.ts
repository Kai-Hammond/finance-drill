/**
 * Answer keys are computed with the app's own finance functions, while the
 * spreadsheet is graded by HyperFormula (Excel-compatible). This test checks
 * the two agree on random inputs, so a key can never disagree with the sheet.
 */
import { HyperFormula } from 'hyperformula';
import { afterAll, describe, expect, it } from 'vitest';
import { evalNumber } from '../src/engine/expr';

const hf = HyperFormula.buildEmpty({ licenseKey: 'gpl-v3' });
const sheet = hf.getSheetId(hf.addSheet('s'))!;
afterAll(() => hf.destroy());

const excel = (formula: string): number => {
  hf.setCellContents({ sheet, col: 0, row: 0 }, [[formula]]);
  return hf.getCellValue({ sheet, col: 0, row: 0 }) as number;
};

const rnd = (lo: number, hi: number, dp = 2) => Number((lo + Math.random() * (hi - lo)).toFixed(dp));

describe('app functions match HyperFormula', () => {
  it.each(Array.from({ length: 40 }, (_, i) => i))('random case %i', () => {
    const r = rnd(0.02, 0.18, 3);
    const flows = [-rnd(800, 2000, 0), ...Array.from({ length: 5 }, () => rnd(-100, 900, 0))];
    const arr = `{${flows.join(',')}}`;
    const n = Math.round(rnd(2, 30, 0));
    const pv = rnd(1000, 100000, 0);
    const cases = [
      `NPV(${r}, ${flows.slice(1).join(', ')})`,
      `MIRR(${arr}, ${r}, ${r + 0.01})`,
      `PMT(${r}, ${n}, ${pv})`,
      `PMT(${r}, ${n}, ${pv}, 500, 1)`,
      `PV(${r}, ${n}, -1000)`,
      `FV(${r}, ${n}, -100, -${pv})`,
      `NPER(${r}, -${(pv * r * 1.5).toFixed(0)}, ${pv})`,
      `RATE(${n}, -${(pv / n * 1.2).toFixed(0)}, ${pv})`,
    ];
    if (flows.slice(1).reduce((a, b) => a + b, 0) > -flows[0]) cases.push(`IRR(${arr})`);
    for (const f of cases) {
      const ours = evalNumber(f);
      const theirs = excel(`=${f}`);
      // HyperFormula rounds results to ~14 significant digits, so compare relatively
      expect(Math.abs(ours - theirs), f).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(theirs)));
    }
  });
});
