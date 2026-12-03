import { describe, expect, it } from 'vitest';
import { irr, mirr, npv, pmt, pv, fv, rate, payback, discountedPayback, eaa } from '../src/engine/functions';

// Reference values worked by hand from the definitions (match Excel / Sheets conventions).
describe('finance functions', () => {
  it('NPV discounts the first value one period (Excel convention)', () => {
    expect(npv(0.1, [100, 100, 100])).toBeCloseTo(248.685, 3);
  });
  it('IRR', () => {
    const r = irr([-1000, 500, 400, 300]);
    expect(-1000 + 500 / (1 + r) + 400 / (1 + r) ** 2 + 300 / (1 + r) ** 3).toBeCloseTo(0, 8);
    expect(r).toBeCloseTo(0.10652, 4);
    expect(irr([-100, 0, 0, 133.1])).toBeCloseTo(0.1, 8);
  });
  it('MIRR', () => {
    // TV of inflows at 12% = 500*1.12^2 + 400*1.12 + 300 = 1375.2
    expect(mirr([-1000, 500, 400, 300], 0.1, 0.12)).toBeCloseTo(Math.cbrt(1.3752) - 1, 10);
  });
  it('PMT / PV / FV / RATE', () => {
    expect(pmt(0.05, 10, 10000)).toBeCloseTo(-1295.045749, 5);
    expect(pv(0.05, 10, -1295.045749)).toBeCloseTo(10000, 3);
    expect(fv(0.05, 10, -100)).toBeCloseTo(1257.789254, 5);
    expect(rate(10, -1295.045749, 10000)).toBeCloseTo(0.05, 8);
  });
  it('payback with interpolation', () => {
    expect(payback([-1000, 400, 400, 400])).toBeCloseTo(2.5, 10);
    expect(discountedPayback(0.1, [-1000, 600, 600])).toBeCloseTo(1 + (1000 - 600 / 1.1) / (600 / 1.21), 10);
  });
  it('EAA', () => {
    expect(eaa(0.1, 3, 248.685)).toBeCloseTo(100, 2);
  });
});
