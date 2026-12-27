import { randomBytes } from 'node:crypto';

import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { LRUCache } from 'lru-cache';
import { z } from 'zod';

import { createClientKeyResolver } from '@proxy/clientIp';
import type { AppEnv } from '@proxy/env';
import { limitRequests, validate } from '@proxy/middleware';
import { problem } from '@proxy/problem';

const TTL_MS = 10 * 60 * 1000;
const MAX_SHARES = 256;
const MAX_BODY_BYTES = 32 * 1024;
const shareId = z.string().regex(/^[A-Za-z0-9_-]{22}$/);
const createSchema = z.strictObject({
  // Compact JWE. Validate its shape and size only: the server never gets the key.
  ciphertext: z.string().max(MAX_BODY_BYTES - 100).regex(/^[\w-]+(?:\.[\w-]+){4}$/),
});
const readSchema = z.strictObject({ id: shareId });

export function syncShareRoutes(trustedProxies: string[]) {
  const shares = new LRUCache<string, string>({ max: MAX_SHARES, ttl: TTL_MS, ttlAutopurge: true });
  const resolveClientKey = createClientKeyResolver(trustedProxies);
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
  });
  // Global limits also bound the number of distinct per-client rate-limit entries.
  const limit = (action: string, perClient: number, global: number) => [
    limitRequests({ limit: global, keyGenerator: () => `${action}:all` }),
    limitRequests({ limit: perClient, keyGenerator: c => resolveClientKey(c.env?.incoming) }),
  ] as const;
  const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: c => problem(c, 413, 'payload-too-large', 'Request body too large'),
  });

  app.post('/shares', ...limit('create', 10, 120), limitBody, validate('json', createSchema), (c) => {
    // Don't evict a share before the time shown to its sender.
    shares.purgeStale();
    if (shares.size >= MAX_SHARES) return problem(c, 503, 'share-unavailable', 'Share storage is full');
    const id = randomBytes(16).toString('base64url');
    shares.set(id, c.req.valid('json').ciphertext);
    return c.json({ id, expiresInSeconds: TTL_MS / 1000 }, 201);
  });

  // The ID is a bearer secret. Keep it out of request URLs and reverse proxy access logs.
  app.post('/shares/read', ...limit('read', 30, 300), limitBody, validate('json', readSchema), (c) => {
    const ciphertext = shares.get(c.req.valid('json').id);
    if (!ciphertext) return problem(c, 404, 'not-found', 'Share not found or expired');
    return c.json({ ciphertext });
  });

  return app;
}
