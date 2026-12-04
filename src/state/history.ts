import type { QuestionType } from '../data/schema';

export interface AnswerRecord {
  qid: string;
  type: QuestionType;
  tags: string[];
  correct: boolean;
  skipped: boolean;
  ms: number;
  prompt: string;
  given: string;
  expected: string;
  /** written only: the AI verdict (partial counts as a miss in accuracy). */
  verdict?: 'correct' | 'partial' | 'incorrect';
}

export interface SessionConfig {
  mode: 'time' | 'count';
  /** seconds for time mode, questions for count mode */
  amount: number;
  difficulty: 0 | 1 | 2 | 3;
  tags: string[];
  types: QuestionType[];
}

export interface SessionRecord {
  at: number;
  config: SessionConfig;
  total: number;
  correct: number;
  accuracy: number;
  /** correct answers per minute */
  cpm: number;
  avgMs: number;
  bestStreak: number;
  durationMs: number;
}

const KEY = 'finance-drill.history.v1';
const MAX = 300;

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode); history just won't persist */
  }
}

export function loadHistory(): SessionRecord[] {
  try {
    const raw = safeGet(KEY);
    return raw ? (JSON.parse(raw) as SessionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSession(rec: SessionRecord): SessionRecord[] {
  const all = [...loadHistory(), rec].slice(-MAX);
  safeSet(KEY, JSON.stringify(all));
  return all;
}

export function summarize(answers: AnswerRecord[], durationMs: number, config: SessionConfig): SessionRecord {
  let streak = 0;
  let best = 0;
  for (const a of answers) {
    streak = a.correct ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  const correct = answers.filter((a) => a.correct).length;
  const total = answers.length;
  return {
    at: Date.now(),
    config,
    total,
    correct,
    accuracy: total ? correct / total : 0,
    cpm: durationMs > 0 ? correct / (durationMs / 60000) : 0,
    avgMs: total ? answers.reduce((s, a) => s + a.ms, 0) / total : 0,
    bestStreak: best,
    durationMs,
  };
}

/** Small preferences (last config, selected tags) – a per-browser convenience. */
const PREFS = 'finance-drill.prefs.v1';
export function loadPrefs<T>(fallback: T): T {
  try {
    const raw = safeGet(PREFS);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}
export function savePrefs<T>(p: T) {
  safeSet(PREFS, JSON.stringify(p));
}
