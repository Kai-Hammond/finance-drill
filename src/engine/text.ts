/**
 * Deterministic grading for "short" answers: a word or phrase compared after
 * normalising case, accents, punctuation, spacing and a leading article.
 */
export function normalizeText(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, '') // drop full stops and abbreviation dots, keep decimal points
    .replace(/[^a-z0-9%.]+/g, ' ')
    .trim()
    .replace(/^(the|a|an)\s+/, '')
    .replace(/\s+/g, ' ');
}

export function shortMatches(given: string, answer: string, accept: string[] = []): boolean {
  const g = normalizeText(given);
  if (!g) return false;
  return [answer, ...accept].some((a) => normalizeText(a) === g);
}
