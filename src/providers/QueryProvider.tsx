import { defaultShouldDehydrateQuery, QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { ReactNode } from 'react';

import { vehicleCapabilitiesQueryKey, type VehicleProxyCapabilities } from '@/api';
import { skodaQueryKeys, volvoQueryKeys } from '@/hooks';
import { LS_KEYS, QUERY_TIMING } from '@/utils';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: QUERY_TIMING.prices.staleTime,
      gcTime: QUERY_TIMING.prices.gcTime,
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

// Async storage adapter for localStorage (required by createAsyncStoragePersister)
const asyncLocalStorage = {
  getItem: (key: string) => Promise.resolve(localStorage.getItem(key)),
  setItem: (key: string, value: string) => {
    localStorage.setItem(key, value);
    return Promise.resolve();
  },
  removeItem: (key: string) => {
    localStorage.removeItem(key);
    return Promise.resolve();
  },
};

const persister = createAsyncStoragePersister({
  storage: asyncLocalStorage,
  key: LS_KEYS.QUERY_CACHE,
});

type Props = {
  children: ReactNode;
};

export const QueryProvider: React.FC<Props> = ({ children }) => (
  <PersistQueryClientProvider
    client={queryClient}
    persistOptions={{
      persister,
      maxAge: QUERY_TIMING.prices.staleTime,
      dehydrateOptions: {
        // Keep private vehicle data in memory and rediscover Volvo visibility on each load.
        shouldDehydrateQuery: query =>
          defaultShouldDehydrateQuery(query) && query.queryKey[0] !== skodaQueryKeys.all[0]
          && query.queryKey[0] !== volvoQueryKeys.all[0]
          && !(query.queryKey[0] === vehicleCapabilitiesQueryKey[0]
            && (query.state.data as VehicleProxyCapabilities | null)?.providers.includes('volvo')),
      },
    }}
  >
    {children}
  </PersistQueryClientProvider>
);
