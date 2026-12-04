/** Browser side of AI grading: sends a written answer to /api/grade with the Google sign-in token. */
import type { Question } from '../data/schema';
import { DRIVE_CLIENT_ID, dropToken, getToken } from '../data/drive';
import { LIMITS, type GradeRequest, type GradeResult } from './written';

export class GradeError extends Error {}

export async function gradeWritten(q: Question, prompt: string, response: string): Promise<GradeResult> {
  if (!DRIVE_CLIENT_ID) throw new GradeError('written answers need google sign-in (VITE_GOOGLE_CLIENT_ID is not set)');
  const body: GradeRequest = { prompt, modelAnswer: q.answer, keyPoints: q.keyPoints ?? [], response: response.slice(0, LIMITS.response) };

  let token: string;
  try {
    token = await getToken();
  } catch (e) {
    throw new GradeError(`sign-in needed to grade: ${(e as Error).message.toLowerCase()}`);
  }

  let res: Response;
  try {
    res = await fetch('/api/grade', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new GradeError('could not reach the grader, check your connection');
  }
  const data = (await res.json().catch(() => ({}))) as Partial<GradeResult> & { error?: string };
  if (res.status === 401) dropToken();
  if (!res.ok || !data.verdict || !Array.isArray(data.hits)) throw new GradeError(data.error ?? `grader error ${res.status}`);
  return { verdict: data.verdict, hits: data.hits, note: data.note ?? '' };
}
