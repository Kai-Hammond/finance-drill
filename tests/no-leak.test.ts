/**
 * Nothing shown before the user answers may give the answer away: answer-box placeholders,
 * prompts, and pre-filled spreadsheet cells. Runs on bank/*.json by default; point
 * LEAK_BANK_DIR at a folder of other bank files (e.g. a Drive export) to audit those too.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BankFile, Question } from '../src/data/schema';
import { PLACEHOLDERS } from '../src/components/placeholders';
import { instantiate, formatValue } from '../src/engine/template';
import { latexEquivalent } from '../src/engine/latex';
import { normalizeText } from '../src/engine/text';

const dir = process.env.LEAK_BANK_DIR ?? join(__dirname, '..', 'bank');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const squash = (s: string) => s.replace(/\s+/g, '').replace(/\\left|\\right/g, '');

/** Whole-word, normalised containment, so "IRR" doesn't match inside "IRRs" etc. */
const mentions = (text: string, term: string) => {
  const t = normalizeText(term);
  return t.length > 0 && ` ${normalizeText(text)} `.includes(` ${t} `);
};

function leaks(q: Question): string[] {
  const found: string[] = [];
  const placeholders = Object.values(PLACEHOLDERS) as string[];

  if (q.type === 'latex') {
    for (const p of placeholders) {
      const bare = p.replace(/^e\.g\.\s*/, '');
      let same = squash(bare) === squash(q.answer);
      try {
        same ||= latexEquivalent(bare, q.answer, q.symbols ?? {});
      } catch {
        /* placeholder uses symbols this question doesn't have: can't be its answer */
      }
      if (same) found.push(`placeholder "${p}" is the answer`);
    }
    if (squash(q.prompt).includes(squash(q.answer))) found.push('prompt contains the answer formula');
  }

  if (q.type === 'short') {
    for (const p of placeholders) if ([q.answer, ...(q.accept ?? [])].some((a) => normalizeText(a) === normalizeText(p))) found.push(`placeholder "${p}" is an accepted answer`);
    for (const a of [q.answer, ...(q.accept ?? [])]) if (mentions(q.prompt, a)) found.push(`prompt contains accepted answer "${a}"`);
  }

  if (q.type === 'numeric' || q.type === 'sheet') {
    if (q.sheet && Object.keys(q.sheet.cells).some((r) => r.toUpperCase() === q.sheet!.answerCell.toUpperCase())) {
      found.push(`answer cell ${q.sheet.answerCell} is pre-filled`);
    }
    if (q.sheet && Object.values(q.sheet.cells).some((v) => v.trim().startsWith('='))) {
      found.push('a pre-filled cell holds a formula');
    }
    // The computed answer showing up in the prompt on most draws is a leak, not a coincidence.
    let hits = 0;
    const draws = 40;
    for (let i = 0; i < draws; i++) {
      const inst = instantiate(q);
      if (inst.answer === undefined) continue;
      const shown = formatValue(inst.answer, q.format ?? 'number');
      if (inst.prompt.includes(shown)) hits++;
    }
    if (hits > draws / 2) found.push(`prompt shows the computed answer on ${hits}/${draws} draws`);
  }

  return found;
}

describe('answer-box placeholders', () => {
  it('only show syntax, never a finance formula or value', () => {
    expect(PLACEHOLDERS.latex).not.toMatch(/C_|r\s*-\s*g|\(1\s*\+\s*r\)/);
  });
});

describe.each(files)('%s gives nothing away before answering', (file) => {
  const bank = JSON.parse(readFileSync(join(dir, file), 'utf8')) as BankFile;
  for (const q of bank.questions) {
    it(q.id, () => {
      expect(leaks(q)).toEqual([]);
    });
  }
});
