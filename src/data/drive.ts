/**
 * Read-only Google Drive loader using the Google Identity Services token flow.
 * Everything happens in the browser: no client secret, no backend. The access
 * token lives in memory only and is never persisted.
 */
import type { LoadedTopic } from './bundled';
import { validateBank } from './validate';

// drive.readonly reads the bank; userinfo.email lets /api/grade check who is asking (allowlist).
const EMAIL_SCOPE = 'https://www.googleapis.com/auth/userinfo.email';
const SCOPE = `https://www.googleapis.com/auth/drive.readonly ${EMAIL_SCOPE}`;
const API = 'https://www.googleapis.com/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const DRIVE_CLIENT_ID: string | undefined = import.meta.env.VITE_GOOGLE_CLIENT_ID || undefined;
/** Folder path from the Drive root, e.g. "Drill Bank" or "Study/Drill Bank". */
export const DRIVE_BANK_PATH: string = import.meta.env.VITE_DRIVE_BANK_PATH || 'Drill Bank';

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken: (o?: { prompt?: string }) => void;
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            callback: (r: TokenResponse) => void;
            error_callback?: (e: { type: string; message?: string }) => void;
          }) => TokenClient;
        };
      };
    };
  }
}

let gisPromise: Promise<void> | null = null;
/** Load Google sign-in early so a later sign-in popup can open inside the user's keypress/tap. */
export function preloadGis() {
  if (DRIVE_CLIENT_ID) loadGis().catch(() => {});
}
function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisPromise = null;
      reject(new Error('Could not load Google sign-in'));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** The current access token, in memory only (never persisted). */
let current: { token: string; exp: number; scope: string } | null = null;

/**
 * Get an access token, reusing the in-memory one while it is valid. A popup only appears when
 * Google needs consent (first use, or the email scope was added after an earlier sign-in).
 */
export function getToken(): Promise<string> {
  if (!DRIVE_CLIENT_ID) return Promise.reject(new Error('VITE_GOOGLE_CLIENT_ID is not set'));
  if (current && current.exp > Date.now() + 60_000 && current.scope.includes(EMAIL_SCOPE)) return Promise.resolve(current.token);
  return loadGis().then(
    () =>
      new Promise<string>((resolve, reject) => {
        const client = window.google!.accounts.oauth2.initTokenClient({
          client_id: DRIVE_CLIENT_ID!,
          scope: SCOPE,
          callback: (r) => {
            if (!r.access_token) return reject(new Error(r.error_description || r.error || 'Sign-in failed'));
            current = { token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3000) * 1000, scope: r.scope ?? '' };
            resolve(r.access_token);
          },
          error_callback: (e) => reject(new Error(e.message || e.type)),
        });
        client.requestAccessToken({ prompt: '' });
      }),
  );
}

/** Forget the in-memory token (e.g. after the server rejected it). */
export function dropToken() {
  current = null;
}

async function api<T>(token: string, url: string): Promise<T> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) dropToken();
  if (!res.ok) throw new Error(`Drive API ${res.status}`);
  return (await res.json()) as T;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

async function findFolder(token: string, path: string): Promise<string> {
  let parent = 'root';
  for (const name of path.split('/').filter(Boolean)) {
    const q = `name = '${esc(name)}' and mimeType = '${FOLDER_MIME}' and '${parent}' in parents and trashed = false`;
    const r = await api<{ files: { id: string }[] }>(token, `${API}?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=5`);
    if (!r.files.length) throw new Error(`Folder "${path}" not found in Drive`);
    parent = r.files[0].id;
  }
  return parent;
}

export async function loadFromDrive(): Promise<{ topics: LoadedTopic[]; problems: string[] }> {
  const token = await getToken();
  const folder = await findFolder(token, DRIVE_BANK_PATH);
  const q = `'${folder}' in parents and trashed = false and name contains '.json'`;
  const list = await api<{ files: { id: string; name: string }[] }>(
    token,
    `${API}?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=200&orderBy=name`,
  );
  const topics: LoadedTopic[] = [];
  const problems: string[] = [];
  for (const f of list.files) {
    try {
      const bank = await api<{ topic?: string }>(token, `${API}/${f.id}?alt=media`);
      const v = validateBank(bank, f.name);
      problems.push(...v.problems);
      if (v.questions.length) topics.push({ file: f.name, topic: bank.topic ?? f.name, questions: v.questions });
    } catch (e) {
      problems.push(`${f.name}: ${(e as Error).message}`);
    }
  }
  if (!topics.length) throw new Error(`No valid question files in "${DRIVE_BANK_PATH}"`);
  return { topics, problems };
}

/** Cache the last Drive bank so a reload doesn't force sign-in. Question content only, no tokens. */
const CACHE = 'finance-drill.drive-bank.v1';
export function cacheDriveBank(topics: LoadedTopic[]) {
  try {
    localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), topics }));
  } catch {
    /* ignore */
  }
}
export function readDriveCache(): { at: number; topics: LoadedTopic[] } | null {
  try {
    const raw = localStorage.getItem(CACHE);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export function clearDriveCache() {
  try {
    localStorage.removeItem(CACHE);
  } catch {
    /* ignore */
  }
}
