import React, { createContext, useContext, useEffect, useState } from 'react';

import { useQuery } from '@tanstack/react-query';

import { discoverVehicleProxy, vehicleCapabilitiesQueryKey, VEHICLE_PROXY_URL, type VehicleProxyCapabilities } from '@/api';
import { LS_KEYS } from '@/utils';

type VehicleProxyContextType = {
  capabilities: VehicleProxyCapabilities | null;
  checking: boolean;
  checkConnection: () => Promise<boolean>;
};

const VehicleProxyContext = createContext<VehicleProxyContextType | null>(null);

export const VehicleProxyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [previewEnabled] = useState(() => {
    const preview = new URLSearchParams(window.location.search).get('preview');
    if (preview === 'volvo' || preview === 'off') return preview === 'volvo';
    try {
      return localStorage.getItem(LS_KEYS.VOLVO_PREVIEW) === 'true';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const url = new URL(window.location.href);
    const preview = url.searchParams.get('preview');
    if (preview !== 'volvo' && preview !== 'off') return;
    try {
      if (preview === 'volvo') localStorage.setItem(LS_KEYS.VOLVO_PREVIEW, 'true');
      else localStorage.removeItem(LS_KEYS.VOLVO_PREVIEW);
    } catch {
      return; // The URL still applies on this page if browser storage is unavailable.
    }
    url.searchParams.delete('preview');
    window.history.replaceState(window.history.state, '', url);
  }, []);

  const { data, isFetching, refetch } = useQuery({
    queryKey: vehicleCapabilitiesQueryKey,
    queryFn: ({ signal }) => discoverVehicleProxy(signal),
    staleTime: 0,
    retry: false,
    networkMode: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  });

  // Preview only controls discoverability; it does not grant access to Volvo accounts or vehicles.
  const capabilities = data?.volvoPreview && !previewEnabled
    ? { providers: data.providers.filter(provider => provider !== 'volvo') }
    : data ?? null;

  return (
    <VehicleProxyContext.Provider value={{
      capabilities,
      checking: isFetching,
      checkConnection: async () => {
        const result = await refetch({ cancelRefetch: false });
        return result.isSuccess && result.data !== null;
      },
    }}>
      {children}
    </VehicleProxyContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useVehicleProxy(): VehicleProxyContextType {
  const context = useContext(VehicleProxyContext);
  if (!context) throw new Error('useVehicleProxy must be used within a VehicleProxyProvider');
  return context;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSkodaProxy(): { proxyUrl: string; baseUrl: string | null } {
  const { capabilities } = useVehicleProxy();
  return {
    // Keep the URL available for checking saved credentials, even when the proxy is unavailable.
    proxyUrl: VEHICLE_PROXY_URL,
    baseUrl: capabilities?.providers.includes('skoda') ? VEHICLE_PROXY_URL : null,
  };
}
