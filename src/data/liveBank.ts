/**
 * The public question bank served by /api/bank (read from the Drive "Drill Bank" folder on the
 * server). No sign-in needed. Returns null when the endpoint isn't configured, so the app can
 * fall back to the cached or bundled bank and the old Drive sign-in loader.
 */
import type { LoadedTopic } from './bundled';
import { validateBank } from './validate';

export async function fetchLiveBank(): Promise<{ topics: LoadedTopic[]; problems: string[] } | null> {
  const res = await fetch('/api/bank', { headers: { accept: 'application/json' } });
  if (res.status === 503 || res.status === 404) return null;
  const data = (await res.json().catch(() => ({}))) as { topics?: LoadedTopic[]; problems?: string[]; error?: string };
  if (!res.ok || !Array.isArray(data.topics)) throw new Error(data.error ?? `bank ${res.status}`);
  // validate again in the browser: same rules as every other source
  const topics = data.topics
    .map((t) => ({ ...t, questions: validateBank({ questions: t.questions }, t.file).questions }))
    .filter((t) => t.questions.length);
  return { topics, problems: data.problems ?? [] };
}
