/**
 * A small expression language shared by:
 *  - question templates (answers, derived variables, prompt placeholders)
 *  - the mini spreadsheet (cell formulas with A1 refs and ranges)
 *  - the LaTeX grader (the LaTeX parser emits the same AST)
 *
 * Grammar (spreadsheet-like):
 *   expr    := add
 *   add     := mul (('+' | '-') mul)*
 *   mul     := unary (('*' | '/') unary)*
 *   unary   := ('-' | '+') unary | pow
 *   pow     := postfix ('^' unary)?          right-associative
 *   postfix := primary '%'?
 *   primary := number | ident | call | cell | range | '(' expr ')'
 *            | '{' expr (',' expr)* '}'     array constant, as in =IRR({-100,60,70})
 */
import { FUNCTIONS, type Value } from './functions';

export type Node =
  | { kind: 'num'; value: number }
  | { kind: 'var'; name: string }
  | { kind: 'cell'; ref: string }
  | { kind: 'range'; from: string; to: string }
  | { kind: 'arr'; items: Node[] }
  | { kind: 'neg'; arg: Node }
  | { kind: 'bin'; op: '+' | '-' | '*' | '/' | '^'; left: Node; right: Node }
  | { kind: 'call'; name: string; args: Node[] };

export class ExprError extends Error {}

type Tok =
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string };

const CELL_RE = /^[A-Za-z]{1,2}[0-9]{1,3}$/;

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) throw new ExprError(`Bad number near "${src.slice(i, i + 6)}"`);
      out.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(src.slice(i))!;
      // allow dotted names only for functions like NORM.S.DIST; strip trailing dots
      const word = m[0].replace(/\.+$/, '');
      out.push({ t: 'id', v: word });
      i += word.length;
      continue;
    }
    if ('+-*/^(),:%;{}'.includes(c)) {
      out.push({ t: 'op', v: c === ';' ? ',' : c });
      i++;
      continue;
    }
    throw new ExprError(`Unexpected "${c}"`);
  }
  return out;
}

export interface ParseOptions {
  /** Treat identifiers like B4 as cell references (spreadsheet mode). */
  cells?: boolean;
}

export function parseExpr(src: string, opts: ParseOptions = {}): Node {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new ExprError(`Expected "${v}"`);
    p++;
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
    while (isOp('*') || isOp('/')) {
      const op = toks[p++].v as '*' | '/';
      left = { kind: 'bin', op, left, right: unary() };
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
    return pow();
  };
  const pow = (): Node => {
    const base = postfix();
    if (isOp('^')) {
      p++;
      return { kind: 'bin', op: '^', left: base, right: unary() };
    }
    return base;
  };
  const postfix = (): Node => {
    let n = primary();
    while (isOp('%')) {
      p++;
      n = { kind: 'bin', op: '/', left: n, right: { kind: 'num', value: 100 } };
    }
    return n;
  };
  const primary = (): Node => {
    const tk = peek();
    if (!tk) throw new ExprError('Unexpected end of formula');
    if (tk.t === 'num') {
      p++;
      return { kind: 'num', value: tk.v };
    }
    if (tk.t === 'op' && tk.v === '(') {
      p++;
      const e = add();
      expect(')');
      return e;
    }
    if (tk.t === 'op' && tk.v === '{') {
      p++;
      const items: Node[] = [add()];
      while (isOp(',')) {
        p++;
        items.push(add());
      }
      expect('}');
      return { kind: 'arr', items };
    }
    if (tk.t === 'id') {
      p++;
      if (isOp('(')) {
        p++;
        const args: Node[] = [];
        if (!isOp(')')) {
          args.push(add());
          while (isOp(',')) {
            p++;
            args.push(add());
          }
        }
        expect(')');
        return { kind: 'call', name: tk.v.toUpperCase(), args };
      }
      if (opts.cells && CELL_RE.test(tk.v)) {
        const ref = tk.v.toUpperCase();
        if (isOp(':')) {
          p++;
          const nx = peek();
          if (!nx || nx.t !== 'id' || !CELL_RE.test(nx.v)) throw new ExprError('Bad range');
          p++;
          return { kind: 'range', from: ref, to: nx.v.toUpperCase() };
        }
        return { kind: 'cell', ref };
      }
      return { kind: 'var', name: tk.v };
    }
    throw new ExprError(`Unexpected "${tk.v}"`);
  };

  const node = add();
  if (p < toks.length) throw new ExprError(`Unexpected "${String(toks[p].v)}"`);
  return node;
}

export interface EvalContext {
  vars?: Record<string, number>;
  cell?: (ref: string) => number;
  range?: (from: string, to: string) => number[];
}

export function evaluate(node: Node, ctx: EvalContext = {}): Value {
  switch (node.kind) {
    case 'num':
      return node.value;
    case 'var': {
      const v = ctx.vars?.[node.name];
      if (v === undefined) throw new ExprError(`Unknown name "${node.name}"`);
      return v;
    }
    case 'cell':
      if (!ctx.cell) throw new ExprError('Cell references not allowed here');
      return ctx.cell(node.ref);
    case 'range':
      if (!ctx.range) throw new ExprError('Ranges not allowed here');
      return ctx.range(node.from, node.to);
    case 'arr':
      return node.items.map((n) => scalar(evaluate(n, ctx)));
    case 'neg':
      return -scalar(evaluate(node.arg, ctx));
    case 'bin': {
      const a = scalar(evaluate(node.left, ctx));
      const b = scalar(evaluate(node.right, ctx));
      switch (node.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return a / b;
        case '^':
          return Math.pow(a, b);
      }
      break;
    }
    case 'call': {
      const fn = FUNCTIONS[node.name];
      if (!fn) throw new ExprError(`Unknown function ${node.name}()`);
      return fn(node.args.map((a) => evaluate(a, ctx)));
    }
  }
  throw new ExprError('Bad expression');
}

export function scalar(v: Value): number {
  if (typeof v === 'number') return v;
  if (v.length === 1) return v[0];
  throw new ExprError('Expected a single value, got a range');
}

/** Parse + evaluate to a number in one go. */
export function evalNumber(src: string, ctx: EvalContext = {}, opts: ParseOptions = {}): number {
  return scalar(evaluate(parseExpr(src, opts), ctx));
}
