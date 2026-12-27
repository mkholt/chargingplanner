import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';

import { VEHICLE_PROXY_URL } from '@/api';
import {
  CarsProvider,
  PriceSettingsProvider,
  VehicleProxyProvider,
  SkodaVaultProvider,
  useCars,
  useSkodaVault,
  useVehicleProxy,
} from '@/contexts';
import { useSyncImport } from '@/hooks';
import { MOCK_SKODA } from '@/test/mocks';
import { createTestQueryClient, stubLocalStorage } from '@/test/utils/testUtils';
import {
  generateExportCode,
  sealAccess,
  type SyncData,
  VaultLockedError,
  WrongExportCodeError,
} from '@/utils';

const PASSWORD = 'correct horse battery';
const EXPORT_CODE = generateExportCode();
const TOKEN = 'imported-token';

/** Run an async action inside act and return what it threw (a rejected act breaks later tests) */
async function actError(action: () => Promise<unknown>): Promise<unknown> {
  let error: unknown;
  await act(async () => {
    await action().catch(e => {
      error = e;
    });
  });
  return error;
}

async function syncDataWithAccess(): Promise<SyncData> {
  return {
    cars: [{
      name: 'Enyaq',
      batterySize: 77,
      maxPower: 11,
      defaultTargetPercent: 90,
      skoda: {
        vin: MOCK_SKODA.VIN,
        expiresAt: '2027-01-22T12:00:00.000Z',
        proxyUrl: VEHICLE_PROXY_URL,
        sealedToken: await sealAccess({ vin: MOCK_SKODA.VIN, token: TOKEN }, EXPORT_CODE),
      },
    }],
  };
}

describe('useSyncImport with Škoda access', () => {
  let store: Record<string, string>;

  beforeEach(() => {
    store = {};
    stubLocalStorage(store);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderImport() {
    const queryClient = createTestQueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <CarsProvider>
          <PriceSettingsProvider>
            <VehicleProxyProvider>
              <SkodaVaultProvider>{children}</SkodaVaultProvider>
            </VehicleProxyProvider>
          </PriceSettingsProvider>
        </CarsProvider>
      </QueryClientProvider>
    );
    return renderHook(() => ({
      syncImport: useSyncImport(),
      cars: useCars().cars,
      vault: useSkodaVault(),
      checking: useVehicleProxy().checking,
    }), { wrapper });
  }

  async function importCar(result: ReturnType<typeof renderImport>['result']) {
    await waitFor(() => expect(result.current.checking).toBe(false));
    const data = await syncDataWithAccess();
    act(() => result.current.syncImport.confirmImport(data, [0], false));
  }

  it('adds the car linked without access until the export code is entered', async () => {
    const { result } = renderImport();

    await importCar(result);

    const car = result.current.cars[0];
    expect(car.defaultTargetPercent).toBe(90);
    expect(car.skoda).toEqual({ vin: MOCK_SKODA.VIN, expiresAt: '2027-01-22T12:00:00.000Z', proxyUrl: VEHICLE_PROXY_URL });
    expect(result.current.syncImport.pendingAccessCount).toBe(1);

    await act(() => result.current.syncImport.completeAccess(EXPORT_CODE));

    expect(result.current.vault.getToken(result.current.cars[0])).toBe(TOKEN);
    expect(result.current.syncImport.pendingAccessCount).toBe(0);
  });

  it('keeps the access pending when the export code is wrong', async () => {
    const { result } = renderImport();
    await importCar(result);

    const error = await actError(() => result.current.syncImport.completeAccess(generateExportCode()));

    expect(error).toBeInstanceOf(WrongExportCodeError);
    expect(result.current.syncImport.pendingAccessCount).toBe(1);
    expect(result.current.vault.getToken(result.current.cars[0])).toBeNull();
  });

  it('stores the access in the vault of this device when it is protected', async () => {
    const { result } = renderImport();
    await act(() => result.current.vault.enable(PASSWORD));
    await importCar(result);

    // While locked, the access stays pending
    act(() => result.current.vault.lock());
    const error = await actError(() => result.current.syncImport.completeAccess(EXPORT_CODE));
    expect(error).toBeInstanceOf(VaultLockedError);
    expect(result.current.syncImport.pendingAccessCount).toBe(1);

    await act(() => result.current.vault.unlock(PASSWORD));
    await act(() => result.current.syncImport.completeAccess(EXPORT_CODE));

    expect(result.current.cars[0].skoda?.token).toBeUndefined();
    expect(result.current.vault.getToken(result.current.cars[0])).toBe(TOKEN);
    expect(Object.values(store).join('\n')).not.toContain(TOKEN);
  });
});
