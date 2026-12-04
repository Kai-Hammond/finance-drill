/**
 * GET /api/bank: the question bank from the Drive "Drill Bank" folder, readable by anyone.
 *
 * The server reads Drive as a service account that has view-only access to that one folder
 * (GOOGLE_SERVICE_ACCOUNT_JSON). The key never leaves the server; visitors only get the
 * validated question JSON. Responses are cached on Vercel's CDN for a minute, so new files
 * show up within about a minute and repeat visits don't hit Drive.
 */
import { validateBank } from '../src/data/validate.js';
import type { Question } from '../src/data/schema.js';

export interface BankEnv {
  /** The service account's JSON key (as downloaded from Google Cloud). SECRET. */
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  /** Drive folder id of the Drill Bank (shared with the service account as Viewer). */
  DRIVE_BANK_FOLDER_ID?: string;
}

export interface BankPayload {
  at: number;
  topics: { file: string; topic: string; questions: Question[] }[];
  problems: string[];
}

type Fetch = typeof fetch;

const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/drive/v3/files';
const TTL = 60_000;

const json = (status: number, body: unknown, cache = 'no-store') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

function pemToDer(pem: string): ArrayBuffer {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

let token: { value: string; exp: number } | null = null;

/** OAuth access token for the service account (JWT bearer grant), cached until shortly before expiry. */
export async function serviceToken(credsJson: string, fetchImpl: Fetch, now = Date.now()): Promise<string> {
  if (token && token.exp > now + 60_000) return token.value;
  const creds = JSON.parse(credsJson) as { client_email?: string; private_key?: string };
  if (!creds.client_email || !creds.private_key) throw new Error('service account JSON is missing client_email/private_key');
  const iat = Math.floor(now / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(
    JSON.stringify({ iss: creds.client_email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 }),
  )}`;
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(creds.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const res = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  token = { value: data.access_token, exp: now + (data.expires_in ?? 3600) * 1000 };
  return token.value;
}

async function drive<T>(url: string, access: string, fetchImpl: Fetch): Promise<T> {
  const res = await fetchImpl(url, { headers: { authorization: `Bearer ${access}` } });
  if (!res.ok) throw new Error(`drive ${res.status}`);
  return (await res.json()) as T;
}

export async function loadBank(env: BankEnv, fetchImpl: Fetch): Promise<BankPayload> {
  const access = await serviceToken(env.GOOGLE_SERVICE_ACCOUNT_JSON!, fetchImpl);
  const folder = env.DRIVE_BANK_FOLDER_ID!.replace(/[^\w-]/g, '');
  const q = `'${folder}' in parents and trashed = false and name contains '.json'`;
  const list = await drive<{ files: { id: string; name: string }[] }>(
    `${API}?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=200&orderBy=name`,
    access,
    fetchImpl,
  );
  const topics: BankPayload['topics'] = [];
  const problems: string[] = [];
  await Promise.all(
    list.files.map(async (f, i) => {
      try {
        const raw = await drive<{ topic?: string }>(`${API}/${encodeURIComponent(f.id)}?alt=media`, access, fetchImpl);
        const v = validateBank(raw, f.name);
        problems.push(...v.problems);
        if (v.questions.length) topics[i] = { file: f.name, topic: raw.topic ?? f.name, questions: v.questions };
      } catch (e) {
        problems.push(`${f.name}: ${(e as Error).message}`);
      }
    }),
  );
  return { at: Date.now(), topics: topics.filter(Boolean), problems };
}

let cached: BankPayload | null = null;

export async function handleBank(request: Request, env: BankEnv, fetchImpl: Fetch = fetch): Promise<Response> {
  if (request.method !== 'GET') return json(405, { error: 'method not allowed' });
  if (!env.GOOGLE_SERVICE_ACCOUNT_JSON || !env.DRIVE_BANK_FOLDER_ID) return json(503, { error: 'bank not configured' });
  try {
    if (!cached || Date.now() - cached.at > TTL) cached = await loadBank(env, fetchImpl);
    if (!cached.topics.length) return json(502, { error: 'no valid question files in the bank folder' });
    return json(200, cached, 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
  } catch (e) {
    console.error(`bank: ${(e as Error).message}`);
    return json(502, { error: 'could not read the question bank' });
  }
}

/** Test hook: forget cached token and bank. */
export function resetBankCache() {
  token = null;
  cached = null;
}
