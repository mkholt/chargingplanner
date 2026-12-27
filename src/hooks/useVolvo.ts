import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { disconnectVolvo, getVolvoEnergy, getVolvoSession, listVolvoVehicles, VolvoProxyError } from '@/api';
import { type Car, useVehicleProxy } from '@/contexts';

export const volvoQueryKeys = {
  all: ['volvo'] as const,
  session: ['volvo', 'session'] as const,
  vehicles: ['volvo', 'vehicles'] as const,
  forCar: (carId: string | null) => ['volvo', 'energy', carId] as const,
};

export function useVolvoEnabled() {
  return useVehicleProxy().capabilities?.providers.includes('volvo') === true;
}

export function useVolvoSession() {
  const enabled = useVolvoEnabled();
  return useQuery({
    queryKey: volvoQueryKeys.session,
    queryFn: ({ signal }) => getVolvoSession(signal),
    enabled,
    staleTime: 30_000,
    retry: false,
    // A local cookie check only; never queries Volvo.
    refetchOnWindowFocus: true,
  });
}

export function useVolvoVehicles() {
  const enabled = useVolvoEnabled();
  const { data: connectionId } = useVolvoSession();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: [...volvoQueryKeys.vehicles, connectionId],
    queryFn: async ({ signal }) => {
      try {
        return await listVolvoVehicles(signal);
      } catch (error) {
        if (error instanceof VolvoProxyError && error.status === 401) {
          queryClient.setQueryData<string | null>(volvoQueryKeys.session, current => current === connectionId ? null : current);
        }
        throw error;
      }
    },
    enabled: enabled && !!connectionId,
    staleTime: 120_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/** No interval, retries, or focus polling. Reads on opening the planner and explicit refresh. */
export function useVolvoVehicle(car: Car | null) {
  const enabled = useVolvoEnabled();
  const vin = car?.volvoVin;
  const session = useVolvoSession();
  const connectionId = session.data;
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [...volvoQueryKeys.forCar(car?.id ?? null), vin, connectionId],
    queryFn: async ({ signal }) => {
      try {
        return await getVolvoEnergy(vin!, signal);
      } catch (error) {
        if (error instanceof VolvoProxyError && error.status === 401) {
          queryClient.setQueryData<string | null>(volvoQueryKeys.session, current => current === connectionId ? null : current);
        }
        throw error;
      }
    },
    enabled: enabled && !!vin && !!connectionId,
    staleTime: 120_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return {
    data: enabled && connectionId ? query.data : undefined,
    pending: enabled && !!vin && (session.isFetching || query.isFetching) && !query.data,
    error: session.error ?? query.error,
    needsSignIn: enabled && !!vin && connectionId === null,
    enabled,
  };
}

export function useVolvoDisconnect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: disconnectVolvo,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: volvoQueryKeys.all });
      queryClient.setQueryData(volvoQueryKeys.session, null);
      queryClient.removeQueries({ queryKey: volvoQueryKeys.vehicles });
      queryClient.removeQueries({ queryKey: ['volvo', 'energy'] });
    },
  });
}
