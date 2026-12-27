import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTestApp, makeSecrets } from './helpers';
import { skodaApi } from './mocks/skodaApi';

const ORIGIN = 'https://charge.example';
const CALLBACK = `${ORIGIN}/api/vehicle/v1/volvo/callback`;
const ID = 'https://auth.volvocars.com/realms/volvocars/protocol/openid-connect';
const API = 'https://api.volvocars.com';
const LIST = `${API}/connected-vehicle/v2/vehicles`;
const ENERGY = `${API}/energy/v2/vehicles/:vin/state`;
const VIN = 'YV1TESTVN00000001';
const OTHER_VIN = 'YV1TESTVN00000002';
const PREFIX = '/v1/volvo';
const SESSION = '__Secure-volvo-session';
const FLOW = '__Secure-volvo-oauth';
const CONNECTED = `${ORIGIN}/?volvo=connected`;
const FAILED = `${ORIGIN}/?volvo=failed`;
const config = {
  clientId: 'test-client', clientSecret: 'test-secret', apiKey: 'test-vcc-key',
  redirectUri: new URL(CALLBACK),
};
const tokenReply = (access = 'access-token', refresh = 'refresh-token', seconds = 600) => HttpResponse.json({
  access_token: access, refresh_token: refresh, expires_in: seconds, refresh_expires_in: 3600,
});
const energyReply = () => HttpResponse.json({
  batteryChargeLevel: { status: 'OK', value: 53, updatedAt: '2026-12-27T10:00:00Z' },
  targetBatteryChargeLevel: { status: 'OK', value: 80 },
  chargerConnectionStatus: { status: 'OK', value: 'CONNECTED' },
  chargingPower: { status: 'ERROR', code: 'NOT_SUPPORTED' },
});
const cookie = (response: Response, name: string) =>
  response.headers.getSetCookie().find(cookie => cookie.startsWith(`${name}=`))?.split(';', 1)[0] ?? '';
const post = { method: 'POST', headers: { Origin: ORIGIN } };
const auth = (cookie: string) => ({ headers: { Cookie: cookie } });

type TestApp = ReturnType<typeof createTestApp>;
function setup() {
  skodaApi.server.use(http.post(`${ID}/token`, () => tokenReply()));
  return createTestApp({ volvo: config, stateDbPath: ':memory:' });
}
async function begin(app: TestApp) {
  const response = await app.request(`${PREFIX}/authorize`, post);
  expect(response.status).toBe(200);
  return { response, url: new URL((await response.json() as { url: string }).url) };
}
function callback(app: TestApp, state: string | null, flowCookie: string, code = 'test-code') {
  return app.request(`${PREFIX}/callback?${new URLSearchParams({ state: state ?? '', code })}`, auth(flowCookie));
}
async function signIn(app: TestApp, code?: string) {
  const { response, url } = await begin(app);
  const result = await callback(app, url.searchParams.get('state'), cookie(response, FLOW), code);
  expect(result.headers.get('Location')).toBe(CONNECTED);
  const session = cookie(result, SESSION);
  expect(session).toMatch(/^__Secure-volvo-session=[\w-]{43}$/);
  return { result, session };
}

const fakeDate = () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-27T12:00:00Z'));
  const time = Date.now();
  return (seconds: number) => vi.setSystemTime(time + seconds * 1000);
};

afterEach(() => vi.useRealTimers());

describe('Volvo sign-in', () => {
  it('only advertises and exposes Volvo when configured', async () => {
    const noVolvo = createTestApp();
    expect(await (await noVolvo.request('/capabilities')).json()).toEqual({ providers: ['skoda'] });
    expect((await noVolvo.request(`${PREFIX}/session`)).status).toBe(404);
    expect(await (await setup().request('/capabilities')).json()).toEqual({ providers: ['skoda', 'volvo'] });
  });

  it('uses read-only scopes, validates single-use state, and keeps the PKCE verifier and tokens off the browser', async () => {
    const app = setup();
    let sent: URLSearchParams | undefined;
    let authorization: string | null = null;
    skodaApi.server.use(http.post(`${ID}/token`, async ({ request }) => {
      sent = new URLSearchParams(await request.text());
      authorization = request.headers.get('Authorization');
      return tokenReply();
    }));
    const { response, url } = await begin(app);
    expect(`${url.origin}${url.pathname}`).toBe(`${ID}/auth`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      redirect_uri: CALLBACK, client_id: config.clientId, code_challenge_method: 'S256', response_type: 'code',
      scope: 'openid conve:vehicle_relation energy:state:read',
    });
    expect(url.searchParams.has('client_secret')).toBe(false);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.getSetCookie()[0]).toMatch(/HttpOnly; Secure; SameSite=Lax/i);
    expect(response.headers.getSetCookie()[0]).toContain('Path=/api/vehicle/v1/volvo');
    const state = url.searchParams.get('state');
    const flow = cookie(response, FLOW);
    expect((await callback(app, state, '')).headers.get('Location')).toBe(FAILED);
    expect((await callback(app, 'a'.repeat(43), flow)).headers.get('Location')).toBe(FAILED);
    expect(sent).toBeUndefined();

    const result = await callback(app, state, flow);
    expect(result.status).toBe(303);
    expect(result.headers.get('Location')).toBe(CONNECTED);
    expect(result.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(result.headers.getSetCookie().join(' ')).not.toMatch(/access-token|refresh-token|test-secret/);
    expect(authorization).toBe(`Basic ${Buffer.from('test-client:test-secret').toString('base64')}`);
    expect(Object.fromEntries(sent!)).toMatchObject({ grant_type: 'authorization_code', code: 'test-code', redirect_uri: CALLBACK });
    expect(createHash('sha256').update(sent!.get('code_verifier')!).digest('base64url')).toBe(url.searchParams.get('code_challenge'));
    expect((await callback(app, state, flow)).headers.get('Location')).toBe(FAILED);
    expect(app.logs()).not.toMatch(/test-code|access-token|refresh-token/);
  });

  it('rejects cross-origin sign-in/disconnect and removes the server session on disconnect', async () => {
    const app = setup();
    expect((await app.request(`${PREFIX}/authorize`, { method: 'POST' })).status).toBe(403);
    const { session } = await signIn(app);
    expect(await (await app.request(`${PREFIX}/session`, auth(session))).json()).toEqual({ connectionId: expect.stringMatching(/^[\w-]{22}$/) });
    expect((await app.request(`${PREFIX}/session`, { method: 'DELETE', headers: { Origin: 'https://other.example', Cookie: session } })).status).toBe(403);
    expect((await app.request(`${PREFIX}/session`, { method: 'DELETE', headers: { Origin: ORIGIN, Cookie: session } })).status).toBe(204);
    expect(await (await app.request(`${PREFIX}/session`, auth(session))).json()).toEqual({ connectionId: null });
    expect((await app.request(`${PREFIX}/vehicles`, auth(session))).status).toBe(401);
  });

  it('stores only encrypted credentials and survives a proxy restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'volvo-sessions-'));
    try {
      const path = join(dir, 'chargingplanner.sqlite');
      const options = { tokenSecrets: makeSecrets(), volvo: config, stateDbPath: path };
      skodaApi.server.use(http.post(`${ID}/token`, () => tokenReply()),
        http.get(LIST, () => HttpResponse.json({ data: [{ vin: VIN }] })));
      const { session } = await signIn(createTestApp(options));
      const db = readFileSync(path).toString('utf8');
      expect(db).not.toContain(session.split('=')[1]);
      expect(db).not.toMatch(/access-token|refresh-token/);
      expect(statSync(path).mode & 0o777).toBe(0o600);
      const restarted = createTestApp(options);
      expect(await (await restarted.request(`${PREFIX}/vehicles`, auth(session))).json()).toEqual({ vehicles: [VIN] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Volvo preview discovery', () => {
  it('marks Volvo as a preview without changing OAuth or vehicle authorization', async () => {
    const app = createTestApp({ volvo: { ...config, preview: true }, stateDbPath: ':memory:' });
    const capabilities = await app.request('/capabilities');
    expect(await capabilities.json()).toEqual({ providers: ['skoda', 'volvo'], volvoPreview: true });
    expect(capabilities.headers.get('Cache-Control')).toBe('no-store');
    expect(capabilities.headers.get('Set-Cookie')).toBeNull();
    await begin(app);
    expect((await app.request(`${PREFIX}/vehicles`)).status).toBe(401);
    expect((await app.request(`${PREFIX}/vehicles/${VIN}/energy`)).status).toBe(401);
  });
});

describe('Volvo vehicle reads', () => {
  it('isolates vehicle data by session, returns only planner fields and coalesces cached reads', async () => {
    const app = setup();
    let lists = 0;
    let readings = 0;
    skodaApi.server.use(
      http.post(`${ID}/token`, async ({ request }) => tokenReply(new URLSearchParams(await request.text()).get('code')!)),
      http.get(LIST, ({ request }) => {
        lists++;
        expect(request.headers.get('vcc-api-key')).toBe(config.apiKey);
        const vin = request.headers.get('Authorization') === 'Bearer first' ? VIN : OTHER_VIN;
        return HttpResponse.json({ data: [{ vin }, { vin: 'invalid' }, { vin }] });
      }),
      http.get(ENERGY, ({ request }) => {
        readings++;
        expect(request.headers.get('Authorization')).toBe('Bearer first');
        return energyReply();
      }),
    );
    const { session: first } = await signIn(app, 'first');
    const { session: second } = await signIn(app, 'second');
    const path = `${PREFIX}/vehicles/${VIN}/energy`;
    expect((await app.request(path)).status).toBe(401);
    expect((await app.request(path, auth(second))).status).toBe(403);
    expect(readings).toBe(0);
    const replies = await Promise.all([app.request(path, auth(first)), app.request(path, auth(first))]);
    for (const res of replies) {
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(await res.json()).toEqual({ reading: {
        batteryPercent: 53, targetPercent: 80, connection: 'connected', updatedAt: '2026-12-27T10:00:00Z',
      } });
    }
    expect(await (await app.request(`${PREFIX}/vehicles`, auth(first))).json()).toEqual({ vehicles: [VIN] });
    await app.request(path, auth(first));
    expect(lists).toBe(2);
    expect(readings).toBe(1);
    expect((await app.request(path, { ...auth(first), method: 'POST' })).status).toBe(404);
  });

  it('keeps the last reading and honors Retry-After without another upstream call', async () => {
    const advance = fakeDate();
    const app = setup();
    let reads = 0;
    skodaApi.server.use(
      http.get(LIST, () => HttpResponse.json({ data: [{ vin: VIN }, { vin: OTHER_VIN }] })),
      http.get(ENERGY, () => ++reads === 1 ? energyReply() : new HttpResponse(null, { status: 429, headers: { 'Retry-After': '90' } })),
    );
    const { session } = await signIn(app);
    const path = `${PREFIX}/vehicles/${VIN}/energy`;
    const good = await (await app.request(path, auth(session))).json() as object;
    advance(121);
    const stale = await app.request(path, auth(session));
    expect(stale.status).toBe(200);
    expect(stale.headers.get('Retry-After')).toBe('90');
    expect(await stale.json()).toEqual({ ...good, stale: true });
    const notCached = await app.request(`${PREFIX}/vehicles/${OTHER_VIN}/energy`, auth(session));
    expect(notCached.status).toBe(429);
    expect(notCached.headers.get('Retry-After')).toBe('90');
    expect(reads).toBe(2);
    advance(212);
    await app.request(path, auth(session));
    expect(reads).toBe(3);
  });

  it('refreshes tokens once for concurrent reads and asks for sign-in after refresh is revoked', async () => {
    const advance = fakeDate();
    const app = setup();
    const refreshTokens: (string | null)[] = [];
    skodaApi.server.use(http.post(`${ID}/token`, async ({ request }) => {
      const form = new URLSearchParams(await request.text());
      if (form.get('grant_type') === 'authorization_code') return tokenReply('first', 'initial-refresh', 40);
      refreshTokens.push(form.get('refresh_token'));
      return refreshTokens.length === 1 ? tokenReply('second', 'rotated-refresh', 100)
        : HttpResponse.json({ error: 'invalid_grant' }, { status: 400 });
    }),
    http.get(LIST, ({ request }) => {
      expect(request.headers.get('Authorization')).toBe('Bearer second');
      return HttpResponse.json({ data: [{ vin: VIN }] });
    }), http.get(ENERGY, () => energyReply()));
    const { session } = await signIn(app);
    advance(41);
    await Promise.all([
      app.request(`${PREFIX}/vehicles`, auth(session)),
      app.request(`${PREFIX}/vehicles/${VIN}/energy`, auth(session)),
    ]).then(responses => responses.forEach(res => expect(res.status).toBe(200)));
    expect(refreshTokens).toEqual(['initial-refresh']);
    advance(342);
    expect((await app.request(`${PREFIX}/vehicles`, auth(session))).status).toBe(401);
    expect(refreshTokens).toEqual(['initial-refresh', 'rotated-refresh']);
    expect(await (await app.request(`${PREFIX}/session`, auth(session))).json()).toEqual({ connectionId: null });
  });
});
