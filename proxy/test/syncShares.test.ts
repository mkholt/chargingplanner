import { afterEach, describe, expect, it, vi } from 'vitest';

import { syncShareRoutes } from '@proxy/routes/syncShares';

const CIPHERTEXT = 'header.encrypted-key.iv.ciphertext.tag';

function relay() {
  const app = syncShareRoutes([]);
  return (path: string, body: unknown) => app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

afterEach(() => vi.restoreAllMocks());

describe('temporary shares', () => {
  it('stores only ciphertext and allows repeated reads', async () => {
    const post = relay();
    const created = await post('/shares', { ciphertext: CIPHERTEXT });
    expect(created.status).toBe(201);
    expect(created.headers.get('cache-control')).toBe('no-store');
    const { id, expiresInSeconds } = await created.json() as { id: string; expiresInSeconds: number };
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(expiresInSeconds).toBe(600);
    for (let i = 0; i < 2; i++) {
      const response = await post('/shares/read', { id });
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({ ciphertext: CIPHERTEXT });
    }
    expect((await relay()('/shares/read', { id })).status).toBe(404);
  });

  it('rejects oversized payloads, plaintext and requests carrying extra fields', async () => {
    const post = relay();
    expect((await post('/shares', { ciphertext: 'a'.repeat(32 * 1024) })).status).toBe(413);
    expect((await post('/shares', { ciphertext: 'plaintext' })).status).toBe(400);
    expect((await post('/shares', { ciphertext: CIPHERTEXT, key: 'ignored' })).status).toBe(400);
  });

  it('expires a share after ten minutes', async () => {
    const start = performance.now();
    const now = vi.spyOn(performance, 'now').mockReturnValue(start);
    const post = relay();
    const { id } = await (await post('/shares', { ciphertext: CIPHERTEXT })).json() as { id: string };
    now.mockReturnValue(start + 600_001);
    expect((await post('/shares/read', { id })).status).toBe(404);
  });

  it('rate limits creation', async () => {
    const post = relay();
    for (let i = 0; i < 10; i++) expect((await post('/shares', { ciphertext: CIPHERTEXT })).status).toBe(201);
    expect((await post('/shares', { ciphertext: CIPHERTEXT })).status).toBe(429);
  });
});
