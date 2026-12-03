import type { BankFile } from './schema';
import { validateBank } from './validate';

export interface LoadedTopic {
  file: string;
  topic: string;
  questions: import('./schema').Question[];
}

/** Seed bank shipped with the app (bank/*.json), used offline / before Drive sign-in. */
const modules = import.meta.glob<BankFile>('../../bank/*.json', { eager: true, import: 'default' });

export function loadBundled(): LoadedTopic[] {
  return Object.entries(modules).map(([path, bank]) => {
    const file = path.split('/').pop()!;
    const { questions, problems } = validateBank(bank, file);
    problems.forEach((p) => console.warn(p));
    return { file, topic: bank.topic ?? file, questions };
  });
}
