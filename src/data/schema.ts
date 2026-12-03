/**
 * Question bank schema. One JSON file per topic; see README "Question schema".
 */
export type QuestionType = 'numeric' | 'sheet' | 'latex';
export type Difficulty = 1 | 2 | 3;
export type AnswerFormat = 'number' | 'money' | 'pct' | 'years' | 'ratio';

/** A random variable: a stepped range or a list of choices. */
export type VarSpec =
  | { min: number; max: number; step?: number }
  | { choices: number[] };

export interface Tolerance {
  /** Absolute tolerance, in the answer's base unit (pct answers are decimals: 0.001 = 0.1pp). */
  abs?: number;
  /** Relative tolerance, e.g. 0.005 = 0.5%. */
  rel?: number;
}

export interface SheetSpec {
  cols: number;
  rows: number;
  /** Pre-filled cells, e.g. { "A1": "Year", "B2": "{{CF0}}" }. Values may use {{expr}} placeholders. */
  cells: Record<string, string>;
  /** The cell the answer is graded from, e.g. "B8". */
  answerCell: string;
}

export interface Question {
  id: string;
  tags: string[];
  type: QuestionType;
  difficulty: Difficulty;
  /** Prompt text. {{expr}} or {{expr|format}} placeholders are filled from vars. Supports inline LaTeX written as \( ... \). */
  prompt: string;
  vars?: Record<string, VarSpec>;
  /** Variables computed from others, evaluated in order. */
  derived?: Record<string, string>;
  /**
   * numeric / sheet: an expression in the formula language (vars, NPV, IRR, {a,b} arrays...).
   * latex: the reference formula in LaTeX.
   */
  answer: string;
  format?: AnswerFormat;
  tolerance?: Tolerance;
  /** Accept the answer with either sign (useful for Excel-style PMT/PV results). */
  ignoreSign?: boolean;
  /** latex only: symbols the user may use and the range used to test equivalence. */
  symbols?: Record<string, [number, number]>;
  sheet?: SheetSpec;
  /** Short worked explanation shown after a miss. Supports placeholders. */
  explain?: string;
  source: string;
}

export interface BankFile {
  topic: string;
  version: number;
  questions: Question[];
}
