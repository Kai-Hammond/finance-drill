import type { BankFile, Question } from './schema';
import { normalizeText } from '../engine/text';

const TYPES = new Set(['numeric', 'sheet', 'latex', 'short', 'written']);
const isStrList = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim().length > 0);
const FORMATS = new Set(['number', 'money', 'pct', 'years', 'ratio']);

/** True when the prompt gives away the answer (a short term, or the whole LaTeX formula). */
export function promptLeaksAnswer(q: Pick<Question, 'type' | 'prompt' | 'answer' | 'accept'>): boolean {
  if (typeof q.prompt !== 'string' || typeof q.answer !== 'string') return false;
  if (q.type === 'short') {
    const prompt = ` ${normalizeText(q.prompt)} `;
    const accept = isStrList(q.accept) ? (q.accept as string[]) : [];
    return [q.answer, ...accept].some((a) => {
      const n = normalizeText(a);
      return n.length > 2 && prompt.includes(` ${n} `);
    });
  }
  if (q.type === 'latex') {
    const squash = (s: string) => s.replace(/\\[,;! ]|\s+/g, '');
    const a = squash(q.answer);
    return a.length > 3 && squash(q.prompt).includes(a);
  }
  return false;
}

/**
 * Light runtime validation so a malformed file from Drive can't crash a drill.
 * Bad questions are skipped and reported; good ones are returned.
 */
export function validateBank(raw: unknown, fileName: string): { questions: Question[]; problems: string[] } {
  const problems: string[] = [];
  const questions: Question[] = [];
  const bank = raw as Partial<BankFile>;
  if (!bank || !Array.isArray(bank.questions)) {
    return { questions, problems: [`${fileName}: missing "questions" array`] };
  }
  const seen = new Set<string>();
  bank.questions.forEach((q, i) => {
    const where = `${fileName} #${i}${q?.id ? ` (${q.id})` : ''}`;
    const errs: string[] = [];
    if (!q || typeof q !== 'object') errs.push('not an object');
    else {
      if (typeof q.id !== 'string' || !q.id) errs.push('id');
      else if (seen.has(q.id)) errs.push('duplicate id');
      if (!Array.isArray(q.tags) || q.tags.length === 0) errs.push('tags');
      if (!TYPES.has(q.type)) errs.push('type');
      if (![1, 2, 3].includes(q.difficulty)) errs.push('difficulty (1-3)');
      if (typeof q.prompt !== 'string') errs.push('prompt');
      if (typeof q.answer !== 'string') errs.push('answer');
      if (typeof q.source !== 'string') errs.push('source');
      if (q.format && !FORMATS.has(q.format)) errs.push('format');
      if (q.type === 'latex' && (!q.symbols || Object.keys(q.symbols).length === 0)) errs.push('symbols (latex)');
      if (q.type === 'short' && q.accept !== undefined && !isStrList(q.accept)) errs.push('accept (list of strings)');
      if (q.type === 'short' && typeof q.answer === 'string' && !q.answer.trim()) errs.push('answer (empty)');
      if (promptLeaksAnswer(q as Question)) errs.push('prompt gives away the answer');
      if (q.type === 'written') {
        if (!isStrList(q.keyPoints) || q.keyPoints!.length < 1 || q.keyPoints!.length > 6) errs.push('keyPoints (1-6 non-empty strings)');
        if (typeof q.answer === 'string' && q.answer.trim().length < 10) errs.push('answer (model answer too short)');
        if (q.vars || q.derived) errs.push('vars/derived (not allowed on written)');
      }
      if (q.type === 'sheet') {
        const s = q.sheet;
        if (!s || !s.cols || !s.rows || !s.answerCell || !s.cells) errs.push('sheet');
        else if (s.cells[s.answerCell]) errs.push('sheet.answerCell must be empty');
      }
    }
    if (errs.length) problems.push(`${where}: bad ${errs.join(', ')}`);
    else {
      seen.add(q.id);
      questions.push(q);
    }
  });
  return { questions, problems };
}
