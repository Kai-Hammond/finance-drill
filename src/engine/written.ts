/** Shared request/response shapes for AI-graded "written" answers (browser <-> /api/grade). */
export type Verdict = 'correct' | 'partial' | 'incorrect';

export interface GradeRequest {
  prompt: string;
  /** The model answer from the question bank. */
  modelAnswer: string;
  keyPoints: string[];
  /** What the user typed. */
  response: string;
}

export interface GradeResult {
  verdict: Verdict;
  /** One entry per key point, in order: did the response cover it? */
  hits: boolean[];
  /** One or two sentences on what was missed or wrong. Empty when nothing was. */
  note: string;
}

export const LIMITS = {
  prompt: 1000,
  modelAnswer: 3000,
  keyPoint: 400,
  keyPoints: 6,
  response: 2000,
} as const;
