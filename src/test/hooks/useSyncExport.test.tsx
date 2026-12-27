import { renderHook, waitFor } from '@testing-library/react';

import type { Car } from '@/contexts';
import { useSyncExport } from '@/hooks';
import { decodeSyncData } from '@/utils';

const CARS: Car[] = [{ id: 'one', name: 'Before', maxPower: 11, batterySize: 77 }];
const UPDATED = CARS.map(car => ({ ...car, name: 'After' }));
const NO_ACCESS = {};

it('immediately hides outputs when the car selection changes or the vault is locked', async () => {
  const { result, rerender } = renderHook(({ cars, ready }) => useSyncExport(cars, null, NO_ACCESS, ready), {
    initialProps: { cars: CARS, ready: true },
  });
  await waitFor(() => expect(result.current.status).toBe('ready'));

  rerender({ cars: UPDATED, ready: true });
  expect(result.current.status).toBe('preparing');
  await waitFor(() => expect(result.current.status).toBe('ready'));
  if (result.current.status !== 'ready') throw new Error('Export not ready');
  const updated = await decodeSyncData(result.current.encoded);
  expect(updated.cars[0].name).toBe('After');

  rerender({ cars: UPDATED, ready: false });
  expect(result.current.status).toBe('preparing');
});
