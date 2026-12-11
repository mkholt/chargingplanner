import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { SKODA_PROXY_URL } from '@/api';
import App from '@/App';
import type { Car } from '@/contexts';
import { MOCK_SKODA } from '@/test/mocks';
import { server } from '@/test/mocks/server';
import { createQueryWrapper, stubLocalStorage } from '@/test/utils/testUtils';
import { LS_KEYS, MS_PER_DAY } from '@/utils';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 15, 12));
  vi.stubGlobal('ResizeObserver', class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('shows no plan above the Škoda charge limit and allows a higher manual target', async () => {
  const car: Car = {
    id: 'car-1',
    name: 'Enyaq',
    batterySize: 77,
    maxPower: 11,
    skoda: {
      vin: MOCK_SKODA.VIN,
      token: 'mock-token',
      expiresAt: new Date(Date.now() + MS_PER_DAY).toISOString(),
      proxyUrl: SKODA_PROXY_URL,
    },
  };
  stubLocalStorage({
    [LS_KEYS.CARS]: JSON.stringify({ cars: [car], selectedId: car.id }),
    [LS_KEYS.SKODA_PROXY]: JSON.stringify({ enabled: true }),
  });
  server.use(http.get(`${SKODA_PROXY_URL}/v1/vehicles/${MOCK_SKODA.VIN}`, () => HttpResponse.json({
    vehicle: {
      vin: MOCK_SKODA.VIN,
      charging: {
        status: { battery: { stateOfChargeInPercent: 85 } },
        settings: { targetStateOfChargeInPercent: 80 },
      },
    },
  })));

  render(<App />, { wrapper: createQueryWrapper() });
  await screen.findByTestId('result-no-charge-needed');
  expect(screen.queryByTestId('result-start')).toBeNull();
  expect(screen.queryByTestId('result-error')).toBeNull();
  expect(screen.getByTestId<HTMLInputElement>('start-percent-input').value).toBe('85');
  const target = screen.getByTestId<HTMLInputElement>('end-percent-input');
  expect(target.value).toBe('80');

  fireEvent.change(target, { target: { value: '90' } });
  expect((await screen.findByTestId('result-energy')).textContent).toContain('4.3 kWh');
  expect(screen.queryByTestId('result-no-charge-needed')).toBeNull();

  fireEvent.change(target, { target: { value: '85' } });
  await screen.findByTestId('result-no-charge-needed');
  expect(screen.queryByTestId('result-start')).toBeNull();
});
