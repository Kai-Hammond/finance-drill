/** /api/bank: service-account token flow, folder listing and validation (Google is mocked). */
import { generateKeyPairSync } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleBank, resetBankCache } from '../server/bank';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const CREDS = JSON.stringify({ client_email: 'reader@test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const ENV = { GOOGLE_SERVICE_ACCOUNT_JSON: CREDS, DRIVE_BANK_FOLDER_ID: 'folder123' };

const good = { topic: 'PE/VC', questions: [{ id: 'q1', tags: ['Funds'], type: 'short', difficulty: 1, prompt: 'Carry?', answer: 'carried interest', source: 's' }] };
const bad = { topic: 'Broken', questions: [{ id: 'x' }] };

function mockGoogle() {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u === 'https://oauth2.googleapis.com/token') {
      const body = new URLSearchParams(String(init?.body));
      const [h, p, sig] = body.get('assertion')!.split('.');
      expect(JSON.parse(atob(h.replace(/-/g, '+').replace(/_/g, '/')))).toMatchObject({ alg: 'RS256' });
      expect(JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/')))).toMatchObject({ iss: 'reader@test.iam.gserviceaccount.com', scope: 'https://www.googleapis.com/auth/drive.readonly' });
      expect(sig.length).toBeGreaterThan(300);
      return Response.json({ access_token: 'sa-token', expires_in: 3600 });
    }
    expect((init?.headers as Record<string, string>).authorization).toBe('Bearer sa-token');
    if (u.includes('/files?')) {
      expect(decodeURIComponent(u)).toContain("'folder123' in parents");
      return Response.json({ files: [{ id: 'a', name: 'a.json' }, { id: 'b', name: 'b.json' }] });
    }
    if (u.includes('/files/a?alt=media')) return Response.json(good);
    if (u.includes('/files/b?alt=media')) return Response.json(bad);
    throw new Error(`unexpected ${u}`);
  });
}

describe('/api/bank', () => {
  beforeEach(() => resetBankCache());

  it('serves validated questions from the folder with CDN caching', async () => {
    const f = mockGoogle();
    const res = await handleBank(new Request('http://x/api/bank'), ENV, f);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage=60');
    const body = await res.json();
    expect(body.topics).toHaveLength(1);
    expect(body.topics[0].questions[0].id).toBe('q1');
    expect(body.problems.join()).toMatch(/b\.json/);
    expect(JSON.stringify(body)).not.toContain('PRIVATE KEY');
  });

  it('caches between requests', async () => {
    const f = mockGoogle();
    await handleBank(new Request('http://x/api/bank'), ENV, f);
    const calls = f.mock.calls.length;
    await handleBank(new Request('http://x/api/bank'), ENV, f);
    expect(f.mock.calls.length).toBe(calls);
  });

  it('reports not configured and hides upstream errors', async () => {
    expect((await handleBank(new Request('http://x/api/bank'), {}, mockGoogle())).status).toBe(503);
    expect((await handleBank(new Request('http://x/api/bank', { method: 'POST' }), ENV, mockGoogle())).status).toBe(405);
    const failing = vi.fn(async () => new Response('nope', { status: 403 }));
    const res = await handleBank(new Request('http://x/api/bank'), ENV, failing);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('nope');
  });
});
