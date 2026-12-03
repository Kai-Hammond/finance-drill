import { evaluate, parseExpr, scalar } from './expr';

export type Grid = Record<string, string>;

export const colName = (c: number) => String.fromCharCode(65 + c);
export const refOf = (c: number, r: number) => `${colName(c)}${r + 1}`;

function parseRef(ref: string): [number, number] {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) throw new Error(`Bad ref ${ref}`);
  const col = m[1].split('').reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0) - 1;
  return [col, parseInt(m[2], 10) - 1];
}

export type CellValue = { kind: 'empty' } | { kind: 'text'; text: string } | { kind: 'num'; value: number } | { kind: 'error'; message: string };

const NUM_RE = /^[-+]?\$?\s*[\d,]*\.?\d+(?:e[-+]?\d+)?\s*%?$/i;

function literal(raw: string): CellValue {
  const s = raw.trim();
  if (!s) return { kind: 'empty' };
  if (NUM_RE.test(s)) {
    const pct = s.endsWith('%');
    const n = parseFloat(s.replace(/[$,%\s]/g, ''));
    return { kind: 'num', value: pct ? n / 100 : n };
  }
  return { kind: 'text', text: s };
}

/** Evaluate every cell of a grid, resolving references and catching cycles. */
export function evaluateGrid(grid: Grid): Record<string, CellValue> {
  const cache: Record<string, CellValue> = {};
  const visiting = new Set<string>();

  const get = (ref: string): CellValue => {
    if (cache[ref]) return cache[ref];
    const raw = grid[ref] ?? '';
    if (!raw.trim().startsWith('=')) return (cache[ref] = literal(raw));
    if (visiting.has(ref)) return { kind: 'error', message: 'Circular reference' };
    visiting.add(ref);
    let out: CellValue;
    try {
      // Absolute refs ($B$1, B$1, $B1) behave like plain refs: there is no fill-down here.
      const src = raw.trim().slice(1).replace(/\$/g, '');
      const node = parseExpr(src, { cells: true });
      const v = scalar(
        evaluate(node, {
          cell: (r) => {
            const cv = get(r);
            if (cv.kind === 'error') throw new Error(cv.message);
            return cv.kind === 'num' ? cv.value : 0;
          },
          range: (from, to) => {
            const [c1, r1] = parseRef(from);
            const [c2, r2] = parseRef(to);
            const vals: number[] = [];
            for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++)
              for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
                const cv = get(refOf(c, r));
                if (cv.kind === 'error') throw new Error(cv.message);
                if (cv.kind === 'num') vals.push(cv.value);
              }
            return vals;
          },
        }),
      );
      out = Number.isFinite(v) ? { kind: 'num', value: v } : { kind: 'error', message: '#NUM!' };
    } catch (e) {
      out = { kind: 'error', message: (e as Error).message };
    }
    visiting.delete(ref);
    return (cache[ref] = out);
  };

  const result: Record<string, CellValue> = {};
  for (const ref of Object.keys(grid)) result[ref] = get(ref);
  return new Proxy(result, { get: (t, k: string) => t[k] ?? get(k) });
}
