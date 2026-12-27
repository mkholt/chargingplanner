import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createCombinedApp } from '@proxy/combinedApp';

import { createTestApp } from './helpers';

const html = '<!doctype html><title>Charging Planner</title>';
let root: string;
let app: ReturnType<typeof createCombinedApp>;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'chargingplanner-'));
  mkdirSync(join(root, 'assets'));
  writeFileSync(join(root, 'index.html'), html);
  writeFileSync(join(root, 'assets/app.js'), 'console.log("planner");');
  writeFileSync(join(root, 'sw.js'), '/* PWA service worker */');
  app = createCombinedApp(createTestApp().app, root);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('combined deployment', () => {
  it.each(['/', '/saved/plans'])('serves the app at %s with revalidation', async (path) => {
    const response = await app.request(path);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.text()).toBe(html);
  });

  it('serves JavaScript assets and the service worker from the app origin', async () => {
    expect(await (await app.request('/assets/app.js')).text()).toBe('console.log("planner");');
    const sw = await app.request('/sw.js', { method: 'HEAD' });
    expect(sw.status).toBe(200);
    expect(sw.headers.get('content-type')).toContain('javascript');
    expect(sw.headers.get('cache-control')).toBe('no-cache');
    expect(await sw.text()).toBe('');
  });

  it('mounts the proxy under /api/skoda without changing its cache policy', async () => {
    const response = await app.request('/api/skoda/healthz');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('dispatches API POSTs to the mounted proxy', async () => {
    const response = await app.request('/api/skoda/v1/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('mounts encrypted sharing under /api/sync without a Škoda token', async () => {
    const response = await app.request('/api/sync/shares', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ciphertext: 'a.b.c.d.e' }),
    });
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it.each(['/api', '/api/skoda/missing', '/api/other'])('never serves SPA HTML on %s', async (path) => {
    const response = await app.request(path);
    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toBe('application/problem+json');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it.each(['/missing.js', '/assets/missing'])('returns 404 for missing asset %s', async (path) => {
    expect((await app.request(path)).status).toBe(404);
  });
});
