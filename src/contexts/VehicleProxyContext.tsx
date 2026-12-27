import React, { createContext, useContext } from 'react';

import { useQuery } from '@tanstack/react-query';

import { discoverVehicleProxy, VEHICLE_PROXY_URL, type VehicleProxyCapabilities } from '@/api';

type VehicleProxyContextType = {
  capabilities: VehicleProxyCapabilities | null;
  checking: boolean;
  checkConnection: () => Promise<boolean>;
};

const VehicleProxyContext = createContext<VehicleProxyContextType | null>(null);

export const VehicleProxyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['vehicleProxyCapabilities'],
    queryFn: ({ signal }) => discoverVehicleProxy(signal),
    staleTime: 0,
    retry: false,
    networkMode: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  });

  return (
    <VehicleProxyContext.Provider value={{
      capabilities: data ?? null,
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
