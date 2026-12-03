/**
 * Spreadsheet evaluation backed by HyperFormula, an Excel-compatible formula
 * engine (https://hyperformula.handsontable.com). Cells use real Excel syntax and
 * semantics: absolute refs, ranges, ~400 functions, Excel error values.
 */
import { DetailedCellError, HyperFormula } from 'hyperformula';

export type Grid = Record<string, string>;

export const colName = (c: number) => String.fromCharCode(65 + c);
export const refOf = (c: number, r: number) => `${colName(c)}${r + 1}`;

function parseRef(ref: string): [number, number] {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) throw new Error(`Bad ref ${ref}`);
  const col = m[1].split('').reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0) - 1;
  return [col, parseInt(m[2], 10) - 1];
}

export type CellValue =
  | { kind: 'empty' }
  | { kind: 'text'; text: string }
  | { kind: 'num'; value: number }
  | { kind: 'error'; message: string };

const ERROR_TEXT: Record<string, string> = {
  CYCLE: 'Circular reference',
  NAME: 'Unknown function or name',
  REF: 'Bad cell reference',
  VALUE: 'Wrong type of argument',
  DIV_BY_ZERO: 'Division by zero',
  NUM: 'No numeric result (e.g. IRR did not converge)',
  NA: 'Value not available',
  ERROR: 'Formula syntax error',
};

/** Evaluate every cell of a grid. Cells outside the grid's bounds read as empty. */
export function evaluateGrid(grid: Grid): Record<string, CellValue> {
  let cols = 1;
  let rows = 1;
  const parsed = Object.keys(grid).map((ref) => {
    const [c, r] = parseRef(ref.toUpperCase());
    cols = Math.max(cols, c + 1);
    rows = Math.max(rows, r + 1);
    return [ref.toUpperCase(), c, r] as const;
  });
  const data: string[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ''));
  for (const [ref, c, r] of parsed) data[r][c] = grid[ref] ?? grid[ref.toLowerCase()] ?? '';

  const hf = HyperFormula.buildFromArray(data, { licenseKey: 'gpl-v3' });
  const read = (ref: string): CellValue => {
    const [col, row] = parseRef(ref);
    if (col >= cols || row >= rows) return { kind: 'empty' };
    const v = hf.getCellValue({ sheet: 0, col, row });
    if (v instanceof DetailedCellError) return { kind: 'error', message: `${v.value} ${ERROR_TEXT[v.type] ?? v.message ?? ''}`.trim() };
    if (typeof v === 'number') return { kind: 'num', value: v };
    if (v === null || v === '') return { kind: 'empty' };
    return { kind: 'text', text: String(v) };
  };

  const result: Record<string, CellValue> = {};
  for (const [ref] of parsed) result[ref] = read(ref);
  hf.destroy();
  return new Proxy(result, { get: (t, k: string) => t[k] ?? { kind: 'empty' } });
}
