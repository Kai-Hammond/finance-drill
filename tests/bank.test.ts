/**
 * Validates every question in bank/*.json: draws many random instances and
 * checks the answer key evaluates, sheets solve, and LaTeX keys parse.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BankFile } from '../src/data/schema';
import { validateBank } from '../src/data/validate';
import { instantiate } from '../src/engine/template';
import { latexEquivalent } from '../src/engine/latex';
import { shortMatches } from '../src/engine/text';

const dir = join(__dirname, '..', 'bank');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

describe.each(files)('%s', (file) => {
  const bank = JSON.parse(readFileSync(join(dir, file), 'utf8')) as BankFile;

  it('passes schema validation with unique ids', () => {
    const { questions, problems } = validateBank(bank, file);
    expect(problems).toEqual([]);
    expect(questions.length).toBe(bank.questions.length);
  });

  for (const q of bank.questions) {
    it(`${q.id} instantiates cleanly`, () => {
      for (let i = 0; i < 200; i++) {
        const inst = instantiate(q);
        expect(inst.prompt).not.toMatch(/\{\{|NaN|undefined/);
        if (q.type === 'latex') {
          expect(latexEquivalent(q.answer, q.answer, q.symbols!)).toBe(true);
        } else if (q.type === 'short') {
          expect(shortMatches(q.answer, q.answer, q.accept)).toBe(true);
        } else if (q.type === 'written') {
          expect(q.keyPoints!.length).toBeGreaterThan(0);
        } else {
          expect(Number.isFinite(inst.answer)).toBe(true);
        }
      }
    });
  }
});
