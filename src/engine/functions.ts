/**
 * Spreadsheet / finance functions. Sign conventions follow Excel and Google
 * Sheets (e.g. PMT of a positive loan is negative) so muscle memory carries over.
 */
export type Value = number | number[];
type Fn = (args: Value[]) => Value;

const flat = (args: Value[]): number[] =>
  args.flatMap((a) => (typeof a === 'number' ? [a] : a)).filter((n) => Number.isFinite(n));

const num = (v: Value | undefined, fallback?: number): number => {
  if (v === undefined) {
    if (fallback === undefined) throw new Error('Missing argument');
    return fallback;
  }
  if (typeof v === 'number') return v;
  if (v.length === 1) return v[0];
  throw new Error('Expected a single value');
};

export function npv(rate: number, flows: number[]): number {
  // Excel NPV: first flow is discounted one period.
  return flows.reduce((acc, cf, i) => acc + cf / Math.pow(1 + rate, i + 1), 0);
}

/** NPV where flows[0] is at t = 0 (undiscounted). */
export function npv0(rate: number, flows: number[]): number {
  return flows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + rate, t), 0);
}

/** Robust root finder: Newton, falling back to bisection on a bracket. */
function solve(f: (x: number) => number, guess: number, lo = -0.9999, hi = 10): number {
  let x = guess;
  for (let i = 0; i < 60; i++) {
    const y = f(x);
    if (Math.abs(y) < 1e-10) return x;
    const h = 1e-6;
    const d = (f(x + h) - y) / h;
    if (!Number.isFinite(d) || d === 0) break;
    const nx = x - y / d;
    if (!Number.isFinite(nx) || nx <= -1) break;
    if (Math.abs(nx - x) < 1e-12) return nx;
    x = nx;
  }
  // bisection: scan for a sign change, then bisect
  const steps = 400;
  let a = lo;
  let fa = f(a);
  for (let i = 1; i <= steps; i++) {
    const b = lo + ((hi - lo) * i) / steps;
    const fb = f(b);
    if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb <= 0) {
      let l = a,
        r = b,
        fl = fa;
      for (let k = 0; k < 200; k++) {
        const m = (l + r) / 2;
        const fm = f(m);
        if (fl * fm <= 0) r = m;
        else {
          l = m;
          fl = fm;
        }
      }
      return (l + r) / 2;
    }
    a = b;
    fa = fb;
  }
  return NaN;
}

export function irr(flows: number[], guess = 0.1): number {
  return solve((r) => npv0(r, flows), guess);
}

export function mirr(flows: number[], financeRate: number, reinvestRate: number): number {
  const n = flows.length - 1;
  let fvPos = 0;
  let pvNeg = 0;
  flows.forEach((cf, t) => {
    if (cf > 0) fvPos += cf * Math.pow(1 + reinvestRate, n - t);
    else pvNeg += cf / Math.pow(1 + financeRate, t);
  });
  return Math.pow(fvPos / -pvNeg, 1 / n) - 1;
}

export function fv(rate: number, nper: number, pmt: number, pv = 0, type = 0): number {
  if (rate === 0) return -(pv + pmt * nper);
  const g = Math.pow(1 + rate, nper);
  return -(pv * g + (pmt * (1 + rate * type) * (g - 1)) / rate);
}

export function pv(rate: number, nper: number, pmt: number, fvv = 0, type = 0): number {
  if (rate === 0) return -(fvv + pmt * nper);
  const g = Math.pow(1 + rate, nper);
  return -(fvv + (pmt * (1 + rate * type) * (g - 1)) / rate) / g;
}

export function pmt(rate: number, nper: number, pvv: number, fvv = 0, type = 0): number {
  if (rate === 0) return -(pvv + fvv) / nper;
  const g = Math.pow(1 + rate, nper);
  return (-rate * (pvv * g + fvv)) / ((1 + rate * type) * (g - 1));
}

export function rate(nper: number, pmtv: number, pvv: number, fvv = 0, type = 0, guess = 0.1): number {
  return solve((r) => {
    if (Math.abs(r) < 1e-12) return pvv + pmtv * nper + fvv;
    const g = Math.pow(1 + r, nper);
    return pvv * g + (pmtv * (1 + r * type) * (g - 1)) / r + fvv;
  }, guess);
}

/** Simple payback period with linear interpolation inside the recovery year. */
export function payback(flows: number[]): number {
  let cum = flows[0];
  if (cum >= 0) return 0;
  for (let t = 1; t < flows.length; t++) {
    const next = cum + flows[t];
    if (next >= 0) return t - 1 + -cum / flows[t];
    cum = next;
  }
  return NaN; // never pays back
}

export function discountedPayback(r: number, flows: number[]): number {
  return payback(flows.map((cf, t) => cf / Math.pow(1 + r, t)));
}

/** Equivalent annual annuity: the level payment with the same NPV over n years. */
export function eaa(r: number, n: number, npvv: number): number {
  return (npvv * r) / (1 - Math.pow(1 + r, -n));
}

export const FUNCTIONS: Record<string, Fn> = {
  SUM: (a) => flat(a).reduce((s, x) => s + x, 0),
  AVERAGE: (a) => {
    const f = flat(a);
    return f.reduce((s, x) => s + x, 0) / f.length;
  },
  MIN: (a) => Math.min(...flat(a)),
  MAX: (a) => Math.max(...flat(a)),
  ABS: (a) => Math.abs(num(a[0])),
  SQRT: (a) => Math.sqrt(num(a[0])),
  LN: (a) => Math.log(num(a[0])),
  EXP: (a) => Math.exp(num(a[0])),
  ROUND: (a) => {
    const f = Math.pow(10, num(a[1], 0));
    return Math.round(num(a[0]) * f) / f;
  },
  NPV: (a) => npv(num(a[0]), flat(a.slice(1))),
  IRR: (a) => irr(flat([a[0]]), num(a[1], 0.1)),
  MIRR: (a) => mirr(flat([a[0]]), num(a[1]), num(a[2])),
  PMT: (a) => pmt(num(a[0]), num(a[1]), num(a[2]), num(a[3], 0), num(a[4], 0)),
  PV: (a) => pv(num(a[0]), num(a[1]), num(a[2]), num(a[3], 0), num(a[4], 0)),
  FV: (a) => fv(num(a[0]), num(a[1]), num(a[2]), num(a[3], 0), num(a[4], 0)),
  RATE: (a) => rate(num(a[0]), num(a[1]), num(a[2]), num(a[3], 0), num(a[4], 0), num(a[5], 0.1)),
  NPER: (a) => {
    const [r, p, v, f, t] = [num(a[0]), num(a[1]), num(a[2]), num(a[3], 0), num(a[4], 0)];
    if (r === 0) return -(v + f) / p;
    const k = p * (1 + r * t);
    return Math.log((k - f * r) / (k + v * r)) / Math.log(1 + r);
  },
  // Non-Excel helpers, handy for answer keys (also usable in the sheet).
  NPV0: (a) => npv0(num(a[0]), flat(a.slice(1))),
  PAYBACK: (a) => payback(flat(a)),
  DPAYBACK: (a) => discountedPayback(num(a[0]), flat(a.slice(1))),
  EAA: (a) => eaa(num(a[0]), num(a[1]), num(a[2])),
};

/** Functions shown to the user as available in the spreadsheet. */
export const SHEET_FUNCTION_HINT = 'NPV IRR MIRR PMT PV FV RATE NPER SUM';
