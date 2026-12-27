import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, closeSync, openSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { EncryptJWT, errors, jwtDecrypt } from 'jose';
import { z } from 'zod';

import type { TokenSecrets } from '@proxy/config';

import type { VolvoTokens } from './api';

export const SESSION_SECONDS = 30 * 24 * 60 * 60;
const MAX_SESSIONS = 2048;
const AUDIENCE = 'vehicle-proxy:volvo-session';
const SECRET_ID = /^[A-Za-z0-9_-]{43}$/;
const hash = (id: string) => createHash('sha256').update(id).digest('hex');
export const isSecretId = (id: string | undefined): id is string => !!id && SECRET_ID.test(id);
const tokensSchema = z.object({
  accessToken: z.string(), refreshToken: z.string(), accessExpiresAt: z.number(), refreshExpiresAt: z.number().optional(), sessionEnd: z.number(),
});

type Session = { tokens: VolvoTokens; sessionEnd: number };

/** Only an opaque ID goes to the browser. The database holds hashed IDs and authenticated, encrypted tokens. */
export function createVolvoSessions(path: string, secrets: TokenSecrets, issuer: string) {
  const key = secrets.keys.get(secrets.currentKid);
  if (!key) throw new Error('Missing session encryption key');
  if (path !== ':memory:') {
    closeSync(openSync(path, 'a', 0o600));
    chmodSync(path, 0o600);
  }
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS auth_sessions (
    id TEXT PRIMARY KEY, payload TEXT NOT NULL, expires_at INTEGER NOT NULL
  ) STRICT`);
  const get = db.prepare('SELECT payload, expires_at FROM auth_sessions WHERE id = ?');
  const exists = db.prepare('SELECT 1 FROM auth_sessions WHERE id = ? AND expires_at > ?');
  const insert = db.prepare('INSERT INTO auth_sessions VALUES (?, ?, ?)');
  const update = db.prepare('UPDATE auth_sessions SET payload = ?, expires_at = ? WHERE id = ?');
  const remove = db.prepare('DELETE FROM auth_sessions WHERE id = ?');
  const purge = db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?');
  const count = db.prepare('SELECT count(*) AS count FROM auth_sessions');

  const seal = (idHash: string, tokens: VolvoTokens, sessionEnd: number, expiresAt: number) => new EncryptJWT({ ...tokens, sessionEnd })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM', kid: secrets.currentKid })
    .setSubject(idHash)
    .setAudience(AUDIENCE)
    .setIssuer(issuer)
    .setExpirationTime(Math.ceil(expiresAt / 1000))
    .encrypt(key);

  const expiry = (tokens: VolvoTokens, sessionEnd: number) => Math.min(tokens.refreshExpiresAt ?? Infinity, sessionEnd);
  const deleteId = (id: string | undefined) => { if (isSecretId(id)) remove.run(hash(id)); };

  return {
    async create(tokens: VolvoTokens, previousId?: string) {
      const id = randomBytes(32).toString('base64url');
      const idHash = hash(id);
      const sessionEnd = Date.now() + SESSION_SECONDS * 1000;
      const expiresAt = expiry(tokens, sessionEnd);
      const payload = await seal(idHash, tokens, sessionEnd, expiresAt);
      purge.run(Date.now());
      if (isSecretId(previousId)) deleteId(previousId);
      if (Number(count.get()?.count) >= MAX_SESSIONS) return null;
      insert.run(idHash, payload, expiresAt);
      return id;
    },
    has(id: string | undefined) {
      return isSecretId(id) && !!exists.get(hash(id), Date.now());
    },
    async get(id: string): Promise<Session | null> {
      if (!isSecretId(id)) return null;
      const idHash = hash(id);
      const row = get.get(idHash);
      if (!row) return null;
      const expiresAt = Number(row.expires_at);
      try {
        if (expiresAt > Date.now() && typeof row.payload === 'string') {
          const { payload } = await jwtDecrypt(row.payload, ({ kid }) => {
            const storedKey = kid ? secrets.keys.get(kid) : undefined;
            if (!storedKey) throw new errors.JWEDecryptionFailed('Unknown key');
            return storedKey;
          }, {
            subject: idHash, issuer, audience: AUDIENCE, requiredClaims: ['exp'],
            keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'],
          });
          const tokens = tokensSchema.safeParse(payload);
          if (tokens.success) {
            const { sessionEnd, ...set } = tokens.data;
            return { tokens: set, sessionEnd };
          }
        }
      } catch (error) {
        if (!(error instanceof errors.JOSEError)) throw error;
      }
      remove.run(idHash);
      return null;
    },
    async update(id: string, tokens: VolvoTokens, sessionEnd: number) {
      // Never recreate a disconnected session after an in-flight refresh. If Volvo rotates the
      // refresh token, extend to its new expiry but never beyond the browser's original session.
      const idHash = hash(id);
      const expiresAt = expiry(tokens, sessionEnd);
      const payload = await seal(idHash, tokens, sessionEnd, expiresAt);
      return update.run(payload, expiresAt, idHash).changes === 1;
    },
    delete: deleteId,
  };
}
