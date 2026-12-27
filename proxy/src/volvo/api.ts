import { z } from 'zod';

import type { VolvoConfig } from '@proxy/config';
import { VinSchema } from '@proxy/schemas';

const VOLVO_ID = 'https://auth.volvocars.com/realms/volvocars/protocol/openid-connect';
const VOLVO_API = 'https://api.volvocars.com';
const SCOPES = 'openid conve:vehicle_relation energy:state:read';
const TIMEOUT_MS = 10_000;

export type VolvoTokens = {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: number;
  refreshExpiresAt?: number;
};

export type VolvoReading = {
  batteryPercent?: number;
  targetPercent?: number;
  connection?: 'connected' | 'disconnected' | 'fault';
  /** When the battery reading was reported by the car, not when we fetched it. */
  updatedAt?: string;
};

export class VolvoError extends Error {
  readonly status: 401 | 403 | 404 | 429 | 502;
  readonly retryAfter?: number;

  constructor(status: VolvoError['status'], retryAfter?: number) {
    super(`Volvo request failed (${status})`);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

const tokenSchema = z.object({
  access_token: z.string().min(1).max(16384),
  refresh_token: z.string().min(1).max(16384).optional(),
  expires_in: z.number().int().positive().max(31_536_000),
  refresh_expires_in: z.number().int().nonnegative().max(31_536_000).optional(),
});
const carsSchema = z.object({ data: z.array(z.object({ vin: z.string() })).max(1000) });
const valueSchema = z.object({ status: z.string(), value: z.unknown(), updatedAt: z.string().optional() });
const energySchema = z.object({
  batteryChargeLevel: valueSchema.nullish(),
  targetBatteryChargeLevel: valueSchema.nullish(),
  chargerConnectionStatus: valueSchema.nullish(),
});

function retryAfter(value: string | null): number {
  if (!value) return 60;
  const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1000);
  return Number.isFinite(seconds) ? Math.max(1, Math.min(seconds, 604_800)) : 60;
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) throw new VolvoError(502);
  return result.data;
}

async function request(url: string, init: RequestInit, kind: 'token' | 'vehicle'): Promise<unknown> {
  try {
    const response = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status === 429) throw new VolvoError(429, retryAfter(response.headers.get('Retry-After')));
    if (kind === 'token' && response.status === 400) {
      const body = await response.json() as { error?: unknown } | null;
      if (body?.error === 'invalid_grant') throw new VolvoError(401);
    }
    if (kind === 'vehicle' && (response.status === 401 || response.status === 403 || response.status === 404)) {
      throw new VolvoError(response.status);
    }
    if (!response.ok) throw new VolvoError(502);
    return await response.json();
  } catch (error) {
    if (error instanceof VolvoError) throw error;
    // Never forward Volvo payloads or errors: they can contain account data.
    throw new VolvoError(502);
  }
}

const percent = (field: z.infer<typeof valueSchema> | null | undefined) => {
  const value = field?.status === 'OK' ? field.value : undefined;
  return typeof value === 'number' && value >= 0 && value <= 100 ? value : undefined;
};
const formValue = (value: string) => new URLSearchParams({ v: value }).toString().slice(2);

export function createVolvoApi(config: VolvoConfig) {
  const credentials = Buffer.from(`${formValue(config.clientId)}:${formValue(config.clientSecret)}`).toString('base64');
  async function exchange(fields: Record<string, string>, previousRefresh?: string): Promise<VolvoTokens> {
    const reply = parse(tokenSchema, await request(`${VOLVO_ID}/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields),
    }, 'token'));
    const refreshToken = reply.refresh_token ?? previousRefresh;
    if (!refreshToken) throw new VolvoError(502);
    const now = Date.now();
    return {
      accessToken: reply.access_token,
      refreshToken,
      accessExpiresAt: now + reply.expires_in * 1000,
      refreshExpiresAt: reply.refresh_expires_in ? now + reply.refresh_expires_in * 1000 : undefined,
    };
  }
  const get = (path: string, accessToken: string) => request(`${VOLVO_API}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}`, 'vcc-api-key': config.apiKey, Accept: 'application/json' },
  }, 'vehicle');

  return {
    authorizationUrl(state: string, challenge: string) {
      const url = new URL(`${VOLVO_ID}/auth`);
      url.search = new URLSearchParams({
        client_id: config.clientId,
        response_type: 'code',
        redirect_uri: config.redirectUri.href,
        scope: SCOPES,
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
      }).toString();
      return url.href;
    },
    exchangeCode: (code: string, verifier: string) => exchange({
      grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: config.redirectUri.href,
    }),
    refresh: (token: string) => exchange({ grant_type: 'refresh_token', refresh_token: token }, token),
    async listVehicles(token: string): Promise<string[]> {
      const { data } = parse(carsSchema, await get('/connected-vehicle/v2/vehicles', token));
      return [...new Set(data.map(({ vin }) => vin).filter(vin => VinSchema.safeParse(vin).success))];
    },
    async readEnergy(token: string, vin: string): Promise<VolvoReading> {
      const body = parse(energySchema, await get(`/energy/v2/vehicles/${encodeURIComponent(vin)}/state`, token));
      const batteryPercent = percent(body.batteryChargeLevel);
      const targetPercent = percent(body.targetBatteryChargeLevel);
      const stamp = body.batteryChargeLevel?.updatedAt;
      const updatedAt = batteryPercent !== undefined && stamp && !Number.isNaN(Date.parse(stamp)) ? stamp : undefined;
      const plug = body.chargerConnectionStatus?.status === 'OK' ? body.chargerConnectionStatus.value : undefined;
      const connection = plug === 'CONNECTED' ? 'connected' : plug === 'DISCONNECTED' ? 'disconnected' : plug === 'FAULT' ? 'fault' : undefined;
      return { batteryPercent, targetPercent, connection, updatedAt };
    },
  };
}
