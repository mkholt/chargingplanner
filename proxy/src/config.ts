import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

import proxyaddr from 'proxy-addr';
import { z } from 'zod';

import { VOLVO_CALLBACK_PATH } from '../../shared/vehicleRoutes';

export type TokenSecrets = {
  currentKid: string;
  keys: Map<string, Uint8Array>;
};

export type VolvoConfig = {
  clientId: string;
  clientSecret: string;
  apiKey: string;
  redirectUri: URL;
  preview?: boolean;
};

export type ProxyConfig = {
  host: string;
  port: number;
  issuer: string;
  trustedProxies: string[];
  cacheTtlSeconds: number;
  logLevel: string;
  tokenSecrets: TokenSecrets;
  stateDbPath?: string;
  volvo?: VolvoConfig;
};

export class ConfigError extends Error {}

const commaList = z
  .string()
  .transform((value) => value.split(',').map((item) => item.trim()).filter(Boolean));

const EnvSchema = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  TOKEN_ISSUER: z.string().min(1).default('skoda-proxy'),
  TRUSTED_PROXIES: commaList.default([]).refine((proxies) => {
    try {
      proxyaddr.compile(proxies);
      return true;
    } catch {
      return false;
    }
  }, 'Must be addresses, CIDR ranges, or loopback / linklocal / uniquelocal'),
  // Bounds how long a revoked Škoda key can still read cached data
  CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(300).default(60),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TOKEN_SECRETS_FILE: z.string().min(1).optional(),
  CREDENTIALS_DIRECTORY: z.string().min(1).optional(),
  STATE_DIRECTORY: z.string().min(1).optional(),
  APP_STATE_DB: z.string().min(1).optional(),
  VOLVO_CLIENT_ID: z.string().trim().min(1).optional(),
  VOLVO_CLIENT_SECRET: z.string().trim().min(1).optional(),
  VOLVO_API_KEY: z.string().trim().regex(/^[!-~]+$/, 'Must be an HTTP API key').optional(),
  VOLVO_REDIRECT_URI: z.url().optional(),
  VOLVO_PREVIEW: z.enum(['true', 'false']).optional(),
});

/** 32 random bytes, standard base64 (e.g. `openssl rand -base64 32`). */
const SecretKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9+/]{43}=$/, 'Each key must be 32 bytes, base64 encoded');

const SecretsFileSchema = z
  .object({
    current: z.string().min(1),
    keys: z.record(z.string().min(1), SecretKeySchema),
  })
  .refine((secrets) => secrets.current in secrets.keys, '"current" must name one of "keys"');

const formatIssues = (error: z.ZodError) =>
  error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');

const loadTokenSecrets = (path: string): TokenSecrets => {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new ConfigError(`Cannot read token secrets file ${path} as JSON`);
  }
  const parsed = SecretsFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ConfigError(`Invalid token secrets file: ${formatIssues(parsed.error)}`);
  }
  return {
    currentKid: parsed.data.current,
    keys: new Map(
      Object.entries(parsed.data.keys).map(([kid, key]) => [kid, new Uint8Array(Buffer.from(key, 'base64'))])
    ),
  };
};

const loadVolvoConfig = (vars: z.infer<typeof EnvSchema>): VolvoConfig | undefined => {
  const { VOLVO_CLIENT_ID: clientId, VOLVO_CLIENT_SECRET: clientSecret, VOLVO_API_KEY: apiKey,
    VOLVO_REDIRECT_URI: rawRedirectUri, VOLVO_PREVIEW: preview } = vars;
  if (!clientId && !clientSecret && !apiKey && !rawRedirectUri) return undefined;
  if (!clientId || !clientSecret || !apiKey || !rawRedirectUri) {
    throw new ConfigError('Volvo requires VOLVO_CLIENT_ID, VOLVO_CLIENT_SECRET, VOLVO_API_KEY and VOLVO_REDIRECT_URI');
  }
  if (clientId.startsWith('dc-')) throw new ConfigError('Use a Volvo developer app registered with the new Volvo ID service');
  const redirectUri = new URL(rawRedirectUri);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(redirectUri.hostname);
  if ((redirectUri.protocol !== 'https:' && !(loopback && redirectUri.protocol === 'http:')) ||
      redirectUri.pathname !== VOLVO_CALLBACK_PATH || redirectUri.username || redirectUri.password ||
      redirectUri.search || redirectUri.hash) {
    throw new ConfigError(`VOLVO_REDIRECT_URI must end with ${VOLVO_CALLBACK_PATH} and use HTTPS (except on localhost)`);
  }
  return { clientId, clientSecret, apiKey, redirectUri, preview: preview === 'true' };
};

/** Parses and validates configuration. Throws ConfigError; messages never include secret values. */
export const loadConfig = (env: NodeJS.ProcessEnv = process.env): ProxyConfig => {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(`Invalid environment: ${formatIssues(parsed.error)}`);
  }
  const vars = parsed.data;

  const secretsPath =
    vars.TOKEN_SECRETS_FILE ??
    (vars.CREDENTIALS_DIRECTORY ? join(vars.CREDENTIALS_DIRECTORY, 'token-secrets') : undefined);
  if (!secretsPath) {
    throw new ConfigError('Set TOKEN_SECRETS_FILE, or run under systemd with LoadCredential=token-secrets:…');
  }

  const volvo = loadVolvoConfig(vars);
  const stateDbPath = vars.APP_STATE_DB ?? (vars.STATE_DIRECTORY ? join(vars.STATE_DIRECTORY, 'chargingplanner.sqlite') : undefined);
  if ((stateDbPath && !isAbsolute(stateDbPath)) || (volvo && !stateDbPath)) {
    throw new ConfigError('Set APP_STATE_DB to an absolute file path outside the web root');
  }
  return {
    ...(volvo ? { volvo } : {}),
    stateDbPath,
    host: vars.HOST,
    port: vars.PORT,
    issuer: vars.TOKEN_ISSUER,
    trustedProxies: vars.TRUSTED_PROXIES,
    cacheTtlSeconds: vars.CACHE_TTL_SECONDS,
    logLevel: vars.LOG_LEVEL,
    tokenSecrets: loadTokenSecrets(secretsPath),
  };
};
