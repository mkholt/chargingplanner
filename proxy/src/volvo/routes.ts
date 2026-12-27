import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { LRUCache } from 'lru-cache';
import { z } from 'zod';

import type { ProxyConfig, VolvoConfig } from '@proxy/config';
import type { AppEnv } from '@proxy/env';
import { limitRequests, validate } from '@proxy/middleware';
import { problem } from '@proxy/problem';
import { VinSchema } from '@proxy/schemas';

import { VEHICLE_API_PATH, VOLVO_PATH } from '../../../shared/vehicleRoutes';

import { createVolvoApi, VolvoError, type VolvoReading } from './api';
import { createVolvoSessions, isSecretId, SESSION_SECONDS } from './sessions';

const AUTH_SECONDS = 600;
const LIST_FRESH_MS = 5 * 60_000;
const READING_FRESH_MS = 120_000;
const READING_RETAIN_MS = 24 * 60 * 60_000;
const randomId = () => randomBytes(32).toString('base64url');
type AppContext = Context<AppEnv>;
type CacheEntry<T> = { data: T; fetchedAt: number };

function inFlight<T>() {
  const pending = new Map<string, Promise<T>>();
  return (key: string, fetch: () => Promise<T>) => {
    const existing = pending.get(key);
    if (existing) return existing;
    const promise = fetch().finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  };
}

export function volvoRoutes(
  config: VolvoConfig,
  stateDbPath: string,
  proxy: Pick<ProxyConfig, 'issuer' | 'tokenSecrets'>,
) {
  const app = new Hono<AppEnv>();
  const api = createVolvoApi(config);
  const sessions = createVolvoSessions(stateDbPath, proxy.tokenSecrets, proxy.issuer);
  const flows = new LRUCache<string, { state: string; verifier: string }>({ max: 512, ttl: AUTH_SECONDS * 1000 });
  const lists = new LRUCache<string, CacheEntry<string[]>>({ max: 2048, ttl: LIST_FRESH_MS });
  const readings = new LRUCache<string, CacheEntry<VolvoReading>>({ max: 4096, ttl: READING_RETAIN_MS });
  const backoffs = new LRUCache<string, number>({ max: 4096 });
  const accessInFlight = inFlight<string>();
  const listsInFlight = inFlight<string[]>();
  const readingsInFlight = inFlight<CacheEntry<VolvoReading>>();
  const secure = config.redirectUri.protocol === 'https:';
  const cookieScope = { path: `${VEHICLE_API_PATH}${VOLVO_PATH}`, httpOnly: true, secure, sameSite: 'Lax' } as const;
  const sessionCookie = `${secure ? '__Secure-' : ''}volvo-session`;
  const flowCookie = `${secure ? '__Secure-' : ''}volvo-oauth`;
  const origin = config.redirectUri.origin;
  const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
    if (c.req.header('Origin') !== origin) return problem(c, 403, 'invalid-origin', 'Invalid origin');
    await next();
  };
  const ipLimit = (limit: number) => limitRequests({ limit, keyGenerator: c => c.get('clientKey') });
  const globalLimit = (limit: number) => limitRequests({ limit, keyGenerator: () => 'volvo' });
  const sessionId = (c: AppContext) => getCookie(c, sessionCookie);
  const redirectResult = (c: AppContext, result: 'connected' | 'failed') => {
    c.header('Referrer-Policy', 'no-referrer');
    return c.redirect(`${origin}/?volvo=${result}`, 303);
  };

  async function withAccess<T>(id: string, action: (token: string) => Promise<T>): Promise<T> {
    try {
      const token = await accessInFlight(id, async () => {
        const session = await sessions.get(id);
        if (!session) throw new VolvoError(401);
        if (session.tokens.accessExpiresAt > Date.now() + 30_000) return session.tokens.accessToken;
        const tokens = await api.refresh(session.tokens.refreshToken);
        if (!(await sessions.update(id, tokens, session.sessionEnd))) throw new VolvoError(401);
        return tokens.accessToken;
      });
      if (!sessions.has(id)) throw new VolvoError(401);
      const data = await action(token);
      if (!sessions.has(id)) throw new VolvoError(401);
      return data;
    } catch (error) {
      if (error instanceof VolvoError && error.status === 401) sessions.delete(id);
      throw error;
    }
  }

  async function backOff<T>(key: string, action: () => Promise<T>): Promise<T> {
    const until = backoffs.get(key) ?? 0;
    if (until > Date.now()) throw new VolvoError(429, Math.ceil((until - Date.now()) / 1000));
    try {
      return await action();
    } catch (error) {
      if (error instanceof VolvoError && error.status === 429) {
        const delay = (error.retryAfter ?? 60) * 1000;
        backoffs.set(key, Date.now() + delay, { ttl: delay });
      }
      throw error;
    }
  }

  function vehicles(id: string) {
    const cached = lists.get(id);
    if (cached && Date.now() - cached.fetchedAt < LIST_FRESH_MS) return Promise.resolve(cached.data);
    return listsInFlight(id, () => backOff(`${id}:list`, async () => {
      const data = await withAccess(id, api.listVehicles);
      lists.set(id, { data, fetchedAt: Date.now() });
      return data;
    }));
  }

  function respondToError(c: AppContext, error: unknown) {
    if (!(error instanceof VolvoError)) throw error;
    if (error.status === 401) {
      return problem(c, 401, 'volvo-sign-in-required', 'Connect the Volvo account again');
    }
    if (error.status === 403 || error.status === 404) {
      return problem(c, error.status, 'volvo-vehicle-unavailable', 'Volvo vehicle data is unavailable');
    }
    if (error.status === 429) {
      return problem(c, 429, 'rate-limited', 'Volvo is limiting requests', { 'Retry-After': String(error.retryAfter ?? 60) });
    }
    return problem(c, 502, 'upstream-unavailable', 'Volvo API is unavailable');
  }

  app.post('/authorize', sameOrigin, ipLimit(5), globalLimit(60), (c) => {
    const previousFlow = getCookie(c, flowCookie);
    if (isSecretId(previousFlow)) flows.delete(previousFlow);
    const id = randomId();
    const state = randomId();
    const verifier = randomId();
    flows.set(id, { state, verifier });
    setCookie(c, flowCookie, id, { ...cookieScope, maxAge: AUTH_SECONDS });
    return c.json({ url: api.authorizationUrl(state, createHash('sha256').update(verifier).digest('base64url')) });
  });

  app.get('/callback', ipLimit(15), globalLimit(120), async (c) => {
    const id = getCookie(c, flowCookie);
    const states = c.req.queries('state');
    const state = states?.length === 1 ? states[0] : undefined;
    const flow = isSecretId(id) ? flows.get(id) : undefined;
    if (!flow || !isSecretId(state) || !timingSafeEqual(Buffer.from(state), Buffer.from(flow.state))) {
      return redirectResult(c, 'failed');
    }
    flows.delete(id!); // single-use, consumed before the upstream request
    deleteCookie(c, flowCookie, cookieScope);
    const codes = c.req.queries('code');
    const code = codes?.length === 1 ? codes[0] : undefined;
    if (c.req.query('error') !== undefined || !code || code.length > 4096) return redirectResult(c, 'failed');
    try {
      const tokens = await api.exchangeCode(code, flow.verifier);
      const session = await sessions.create(tokens, sessionId(c));
      if (!session) return redirectResult(c, 'failed');
      setCookie(c, sessionCookie, session, { ...cookieScope, maxAge: SESSION_SECONDS });
      return redirectResult(c, 'connected');
    } catch (error) {
      if (!(error instanceof VolvoError)) throw error;
      return redirectResult(c, 'failed');
    }
  });

  app.get('/session', ipLimit(120), (c) => {
    const id = sessionId(c);
    // A non-secret cache identifier lets other tabs distinguish an account switch. It cannot authenticate.
    const connectionId = isSecretId(id) && sessions.has(id)
      ? createHash('sha256').update(`volvo-cache:${id}`).digest('base64url').slice(0, 22)
      : null;
    return c.json({ connectionId });
  });
  app.delete('/session', sameOrigin, ipLimit(30), (c) => {
    sessions.delete(sessionId(c));
    deleteCookie(c, sessionCookie, cookieScope);
    return c.body(null, 204);
  });

  app.get('/vehicles', ipLimit(30), globalLimit(180), async (c) => {
    const id = sessionId(c);
    if (!isSecretId(id) || !sessions.has(id)) return respondToError(c, new VolvoError(401));
    try {
      return c.json({ vehicles: await vehicles(id) });
    } catch (error) {
      return respondToError(c, error);
    }
  });

  app.get('/vehicles/:vin/energy', ipLimit(60), globalLimit(240), validate('param', z.object({ vin: VinSchema })), async (c) => {
    const id = sessionId(c);
    if (!isSecretId(id) || !sessions.has(id)) return respondToError(c, new VolvoError(401));
    const { vin } = c.req.valid('param');
    c.set('vin', vin);
    const key = `${id}:${vin}`;
    try {
      // Check this account's vehicle list before requesting energy data for a VIN.
      if (!(await vehicles(id)).includes(vin)) throw new VolvoError(403);
      const cached = readings.get(key);
      if (cached && Date.now() - cached.fetchedAt < READING_FRESH_MS) return c.json({ reading: cached.data });
      const latest = await readingsInFlight(key, () => backOff(`${id}:energy`, async () => {
        const data = await withAccess(id, token => api.readEnergy(token, vin));
        const entry = { data, fetchedAt: Date.now() };
        readings.set(key, entry);
        return entry;
      }));
      return c.json({ reading: latest.data });
    } catch (error) {
      if (error instanceof VolvoError && error.status === 429 && sessions.has(id)) {
        const cached = readings.get(key);
        if (cached) return c.json({ reading: cached.data, stale: true }, 200, { 'Retry-After': String(error.retryAfter ?? 60) });
      }
      return respondToError(c, error);
    }
  });
  return app;
}
