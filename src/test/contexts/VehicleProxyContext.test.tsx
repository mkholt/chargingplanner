import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';

import { VEHICLE_PROXY_URL } from '@/api';
import { VEHICLE_CAPABILITIES_URL } from '@/api/config';
import { VehicleProxyProvider, useSkodaProxy, useVehicleProxy } from '@/contexts';
import { server } from '@/test/mocks/server';
import { createTestQueryClient, stubLocalStorage } from '@/test/utils/testUtils';

const discoveryUrl = VEHICLE_CAPABILITIES_URL;

function renderProxy() {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <VehicleProxyProvider>{children}</VehicleProxyProvider>
    </QueryClientProvider>
  );
  return renderHook(() => ({ proxy: useVehicleProxy(), skoda: useSkodaProxy() }), { wrapper });
}

describe('vehicle proxy detection', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('enables a detected provider automatically and ignores the old opt-out and any advertised URL', async () => {
    stubLocalStorage({ 'ev-skoda-proxy': JSON.stringify({ enabled: false }) });
    server.use(http.get(discoveryUrl, () => HttpResponse.json({ providers: ['skoda'], url: 'https://other.example' })));
    const { result } = renderProxy();

    await waitFor(() => expect(result.current.skoda.baseUrl).toBe(`${window.location.origin}/api/vehicle`));
    expect(result.current.proxy.capabilities).toEqual({ providers: ['skoda'] });
  });

  it('does not enable the proxy when discovery returns 404', async () => {
    server.use(http.get(discoveryUrl, () => new HttpResponse(null, { status: 404 })));
    const { result } = renderProxy();

    await waitFor(() => expect(result.current.proxy.checking).toBe(false));
    expect(result.current.skoda.baseUrl).toBeNull();
  });

  it('does not treat a static website as a proxy even when previously enabled', async () => {
    stubLocalStorage({ 'ev-skoda-proxy': JSON.stringify({ enabled: true }) });
    server.use(http.get(discoveryUrl, () => HttpResponse.html('<!doctype html>')));
    const { result } = renderProxy();

    await waitFor(() => expect(result.current.proxy.checking).toBe(false));
    expect(result.current.proxy.capabilities).toBeNull();
    expect(result.current.skoda.baseUrl).toBeNull();
  });

  it('does not enable Škoda when the proxy advertises no providers', async () => {
    server.use(http.get(discoveryUrl, () => HttpResponse.json({ providers: [] })));
    const { result } = renderProxy();

    await waitFor(() => expect(result.current.proxy.capabilities).toEqual({ providers: [] }));
    expect(result.current.skoda.baseUrl).toBeNull();
  });

  it('retains known capabilities on a transient outage but clears them when the proxy is removed', async () => {
    const { result } = renderProxy();
    await waitFor(() => expect(result.current.skoda.baseUrl).toBe(VEHICLE_PROXY_URL));

    server.use(http.get(discoveryUrl, () => new HttpResponse(null, { status: 503 })));
    await act(async () => expect(await result.current.proxy.checkConnection()).toBe(false));
    expect(result.current.skoda.baseUrl).toBe(VEHICLE_PROXY_URL);

    server.use(http.get(discoveryUrl, () => new HttpResponse(null, { status: 404 })));
    await act(async () => expect(await result.current.proxy.checkConnection()).toBe(false));
    expect(result.current.skoda.baseUrl).toBeNull();
  });
});
