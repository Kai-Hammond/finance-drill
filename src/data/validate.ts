import type { BankFile, Question } from './schema';

const TYPES = new Set(['numeric', 'sheet', 'latex']);
const FORMATS = new Set(['number', 'money', 'pct', 'years', 'ratio']);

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
