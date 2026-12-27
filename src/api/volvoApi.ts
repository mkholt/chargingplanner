import { VIN_PATTERN } from '@/utils/constants';

import { VOLVO_PATH } from '../../shared/vehicleRoutes';

import { VEHICLE_PROXY_URL } from './config';

export type VolvoReading = {
  batteryPercent?: number;
  targetPercent?: number;
  connection?: 'connected' | 'disconnected' | 'fault';
  updatedAt?: string;
};

export type VolvoEnergy = { reading: VolvoReading; stale: boolean };

export class VolvoProxyError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Volvo proxy request failed (${status})`);
    this.status = status;
  }
}

async function request(path: string, method: 'GET' | 'POST' | 'DELETE', signal?: AbortSignal) {
  const response = await fetch(`${VEHICLE_PROXY_URL}${VOLVO_PATH}${path}`, {
    method, signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
  });
  if (!response.ok) throw new VolvoProxyError(response.status);
  return response;
}

export async function getVolvoSession(signal: AbortSignal): Promise<string | null> {
  const body = await (await request('/session', 'GET', signal)).json() as { connectionId?: unknown } | null;
  const id = body?.connectionId;
  if (id !== null && (typeof id !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(id))) throw new VolvoProxyError(502);
  return id;
}

export async function startVolvoSignIn() {
  const body = await (await request('/authorize', 'POST')).json() as { url?: unknown } | null;
  if (typeof body?.url !== 'string') throw new VolvoProxyError(502);
  const url = new URL(body.url);
  if (url.origin !== 'https://auth.volvocars.com' || url.pathname !== '/realms/volvocars/protocol/openid-connect/auth' ||
      url.username || url.password) throw new VolvoProxyError(502);
  window.location.assign(url.href);
}

export async function disconnectVolvo() {
  await request('/session', 'DELETE');
}

export async function listVolvoVehicles(signal: AbortSignal): Promise<string[]> {
  const body = await (await request('/vehicles', 'GET', signal)).json() as { vehicles?: unknown } | null;
  if (!Array.isArray(body?.vehicles)) throw new VolvoProxyError(502);
  return body.vehicles.filter((vin): vin is string => typeof vin === 'string' && VIN_PATTERN.test(vin));
}

const percent = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 100 ? value : undefined;

export async function getVolvoEnergy(vin: string, signal: AbortSignal): Promise<VolvoEnergy> {
  const response = await request(`/vehicles/${encodeURIComponent(vin)}/energy`, 'GET', signal);
  const body = await response.json() as { reading?: Record<string, unknown>; stale?: unknown } | null;
  if (!body?.reading || typeof body.reading !== 'object' || Array.isArray(body.reading)) throw new VolvoProxyError(502);
  const { batteryPercent, targetPercent, connection, updatedAt } = body.reading;
  return {
    reading: {
      batteryPercent: percent(batteryPercent),
      targetPercent: targetPercent === 0 ? undefined : percent(targetPercent),
      connection: connection === 'connected' || connection === 'disconnected' || connection === 'fault' ? connection : undefined,
      updatedAt: typeof updatedAt === 'string' && !Number.isNaN(Date.parse(updatedAt)) ? updatedAt : undefined,
    },
    stale: body.stale === true,
  };
}
