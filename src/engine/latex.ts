/**
 * Parse a (small, practical) subset of LaTeX math into the shared expression
 * AST so a typed formula can be graded by evaluation rather than string match.
 *
 * Supported: + - \cdot \times * / \div, ^{...}, \frac{}{} (\dfrac, \tfrac),
 * \sqrt{} and \sqrt[n]{}, \ln \log \exp, ( ) [ ] { } \left \right, implicit
 * multiplication (2r, (1+r)C), subscripted symbols (r_E, r_{E}, CF_{1}),
 * and an optional "LHS =" prefix (only the right-hand side is graded).
 */
import { evaluate, scalar, type Node } from './expr';

export class LatexError extends Error {}

type Tok =
  | { t: 'num'; v: number }
  | { t: 'sym'; v: string }
  | { t: 'cmd'; v: string }
  | { t: 'op'; v: string };

/** Normalise `x_{ab}` to `x_ab` and drop spacing commands. */
export function normalizeLatex(src: string): string {
  let s = src;
  const eq = s.lastIndexOf('=');
  if (eq >= 0) s = s.slice(eq + 1);
  s = s.replace(/\\(?:,|;|!|:|\s|quad|qquad)/g, ' ');
  s = s.replace(/_\{\s*([A-Za-z0-9]+)\s*\}/g, '_$1');
  s = s.replace(/\\(?:mathrm|text|operatorname)\{([A-Za-z0-9_]+)\}/g, '$1');
  return s;
}

function tokenize(raw: string, symbols: string[]): Tok[] {
  const src = normalizeLatex(raw);
  // longest symbol first so CF_1 wins over C
  const syms = [...symbols].sort((a, b) => b.length - a.length);
  const out: Tok[] = [];
  let i = 0;
  let afterCaret = false;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '\\') {
      // Greek-letter symbols such as \beta are declared with their backslash.
      const rest = src.slice(i);
      const g = syms.find((s) => s.startsWith('\\') && rest.startsWith(s) && !/[A-Za-z]/.test(rest[s.length] ?? ''));
      if (g) {
        out.push({ t: 'sym', v: g });
        i += g.length;
        afterCaret = false;
        continue;
      }
      const m = /^\\([A-Za-z]+|.)/.exec(src.slice(i));
      if (!m) throw new LatexError('Stray backslash');
      i += m[0].length;
      const name = m[1];
      if (name === 'left' || name === 'right' || name === 'big' || name === 'Big') continue;
      if (name === '{' || name === '}') {
        out.push({ t: 'op', v: name === '{' ? '(' : ')' });
        continue;
      }
      if (name === '%') {
        out.push({ t: 'op', v: '%' });
        continue;
      }
      out.push({ t: 'cmd', v: name });
      afterCaret = false;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      // In LaTeX, x^12 means x^1 followed by 2; mirror that so grading matches the preview.
      const m = afterCaret ? /^[0-9]/.exec(src.slice(i)) : /^(?:\d+\.?\d*|\.\d+)/.exec(src.slice(i));
      if (!m) throw new LatexError('Bad number');
      out.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
      afterCaret = false;
      continue;
    }
    if (/[A-Za-z]/.test(c)) {
      const rest = src.slice(i);
      const hit = syms.find((s) => rest.startsWith(s));
      if (hit) {
        out.push({ t: 'sym', v: hit });
        i += hit.length;
      } else {
        const m = /^[A-Za-z](?:_[A-Za-z0-9])?/.exec(rest)!;
        throw new LatexError(`Unknown symbol "${m[0]}"`);
      }
      afterCaret = false;
      continue;
    }
    if ('+-*/^()[]{}%'.includes(c)) {
      out.push({ t: 'op', v: c });
      afterCaret = c === '^';
      i++;
      continue;
    }
    throw new LatexError(`Unexpected "${c}"`);
  }
  return out;
}

const FUNCS: Record<string, string> = { ln: 'LN', log: 'LN', exp: 'EXP' };
const MUL_CMDS = new Set(['cdot', 'times']);

export function parseLatex(src: string, symbols: string[]): Node {
  const toks = tokenize(src, symbols);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;
  const isCmd = (v: string) => peek()?.t === 'cmd' && peek()!.v === v;

  const group = (): Node => {
    // a braced group, or a single atom (e.g. \frac12 or x^2)
    if (isOp('{')) {
      p++;
      const e = add();
      if (!isOp('}')) throw new LatexError('Missing }');
      p++;
      return e;
    }
    return atom();
  };

  const startsPrimary = () => {
    const tk = peek();
    if (!tk) return false;
    if (tk.t === 'num' || tk.t === 'sym') return true;
    if (tk.t === 'op') return tk.v === '(' || tk.v === '[' || tk.v === '{';
    if (tk.t === 'cmd') return !MUL_CMDS.has(tk.v) && tk.v !== 'div';
    return false;
  };

  const add = (): Node => {
    let left = mul();
    while (isOp('+') || isOp('-')) {
      const op = toks[p++].v as '+' | '-';
      left = { kind: 'bin', op, left, right: mul() };
    }
    return left;
  };

  const mul = (): Node => {
    let left = unary();
    for (;;) {
      if (isOp('*') || (peek()?.t === 'cmd' && MUL_CMDS.has(String(peek()!.v)))) {
        p++;
        left = { kind: 'bin', op: '*', left, right: unary() };
      } else if (isOp('/') || isCmd('div')) {
        p++;
        left = { kind: 'bin', op: '/', left, right: unary() };
      } else if (startsPrimary()) {
        left = { kind: 'bin', op: '*', left, right: power() };
      } else break;
    }
    return left;
  };

  const unary = (): Node => {
    if (isOp('-')) {
      p++;
      return { kind: 'neg', arg: unary() };
    }
    if (isOp('+')) {
      p++;
      return unary();
    }
    return power();
  };

  const power = (): Node => {
    let base = atom();
    while (isOp('%')) {
      p++;
      base = { kind: 'bin', op: '/', left: base, right: { kind: 'num', value: 100 } };
    }
    if (isOp('^')) {
      p++;
      let exp: Node;
      if (isOp('-')) {
        p++;
        exp = { kind: 'neg', arg: group() };
      } else exp = group();
      return { kind: 'bin', op: '^', left: base, right: exp };
    }
    return base;
  };

  const atom = (): Node => {
    const tk = peek();
    if (!tk) throw new LatexError('Formula ends early');
    if (tk.t === 'num') {
      p++;
      return { kind: 'num', value: tk.v };
    }
    if (tk.t === 'sym') {
      p++;
      return { kind: 'var', name: tk.v };
    }
    if (tk.t === 'op') {
      const close: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
      if (close[tk.v]) {
        p++;
        const e = add();
        if (!isOp(close[tk.v])) throw new LatexError(`Missing ${close[tk.v]}`);
        p++;
        return e;
      }
      throw new LatexError(`Unexpected "${tk.v}"`);
    }
    // commands
    p++;
    switch (tk.v) {
      case 'frac':
      case 'dfrac':
      case 'tfrac': {
        const a = group();
        const b = group();
        return { kind: 'bin', op: '/', left: a, right: b };
      }
      case 'sqrt': {
        let n: Node = { kind: 'num', value: 2 };
        if (isOp('[')) {
          p++;
          n = add();
          if (!isOp(']')) throw new LatexError('Missing ]');
          p++;
        }
        const x = group();
        return { kind: 'bin', op: '^', left: x, right: { kind: 'bin', op: '/', left: { kind: 'num', value: 1 }, right: n } };
      }
      case 'pi':
        return { kind: 'num', value: Math.PI };
      default:
        if (FUNCS[tk.v]) return { kind: 'call', name: FUNCS[tk.v], args: [power()] };
        throw new LatexError(`Unsupported command \\${tk.v}`);
    }
  };

  if (toks.length === 0) throw new LatexError('Empty formula');
  const node = add();
  if (p < toks.length) throw new LatexError(`Unexpected "${String(toks[p].v)}"`);
  return node;
}

export type SymbolRanges = Record<string, [number, number]>;

/**
 * Two formulas are equivalent if they agree at several random points drawn
 * from each symbol's test range.
 */
export function latexEquivalent(
  user: string,
  expected: string,
  ranges: SymbolRanges,
  trials = 8,
): boolean {
  const names = Object.keys(ranges);
  const u = parseLatex(user, names);
  const e = parseLatex(expected, names);
  let checked = 0;
  for (let k = 0; k < trials * 3 && checked < trials; k++) {
    const vars: Record<string, number> = {};
    for (const n of names) {
      const [lo, hi] = ranges[n];
      vars[n] = lo + Math.random() * (hi - lo);
    }
    const ev = scalar(evaluate(e, { vars }));
    if (!Number.isFinite(ev)) continue;
    const uv = scalar(evaluate(u, { vars }));
    if (!Number.isFinite(uv)) return false;
    if (Math.abs(uv - ev) > 1e-6 * Math.max(1, Math.abs(ev))) return false;
    checked++;
  }
  return checked >= 3;
}
