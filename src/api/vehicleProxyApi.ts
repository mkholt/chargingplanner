import { VEHICLE_CAPABILITIES_URL } from './config';

export const vehicleCapabilitiesQueryKey = ['vehicleProxyCapabilities'] as const;

export type VehicleProxyCapabilities = {
  providers: readonly string[];
  volvoPreview?: true;
};

/** Detect providers on this deployment; never accept a proxy URL from a response or user input. */
export async function discoverVehicleProxy(signal?: AbortSignal): Promise<VehicleProxyCapabilities | null> {
  const response = await fetch(VEHICLE_CAPABILITIES_URL, {
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    signal,
  });
  // Static deployments may answer with a 404 or the SPA's HTML fallback.
  if (response.status === 404 || response.status === 405) return null;
  if (!response.ok) throw new Error(`Vehicle proxy discovery failed (${response.status})`);
  if (response.status === 204 || response.headers.get('content-type')?.includes('text/html')) return null;

  const body = await response.json() as Partial<VehicleProxyCapabilities> | null;
  return Array.isArray(body?.providers) && body.providers.every(provider => typeof provider === 'string')
    ? { providers: body.providers, ...(body.volvoPreview === true && { volvoPreview: true }) }
    : null;
}
