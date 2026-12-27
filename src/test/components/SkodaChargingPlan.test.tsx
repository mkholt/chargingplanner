import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { VEHICLE_PROXY_URL } from '@/api';
import { API_BASE } from '@/api/config';
import App from '@/App';
import type { Car } from '@/contexts';
import { getMockApiResponse, MOCK_SKODA } from '@/test/mocks';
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

function seedLinkedCar(enabled = true) {
  const car: Car = {
    id: 'car-1',
    name: 'Enyaq',
    batterySize: 77,
    maxPower: 11,
    skoda: {
      vin: MOCK_SKODA.VIN,
      token: 'mock-token',
      expiresAt: new Date(Date.now() + MS_PER_DAY).toISOString(),
      proxyUrl: VEHICLE_PROXY_URL,
    },
  };
  stubLocalStorage({
    [LS_KEYS.CARS]: JSON.stringify({ cars: [car], selectedId: car.id }),
    ...(enabled ? {} : { [MOCK_SKODA.ABSENT_STORAGE_KEY]: 'true' }),
  });
}

function pullToRefresh() {
  const title = screen.getByTestId('app-title');
  fireEvent.touchStart(title, { touches: [{ clientY: 20 }] });
  fireEvent.touchMove(title, { touches: [{ clientY: 220 }] });
  fireEvent.touchEnd(title);
}

it('shows no plan above the Škoda charge limit and allows a higher manual target', async () => {
  seedLinkedCar();
  server.use(http.get(`${VEHICLE_PROXY_URL}/v1/vehicles/${MOCK_SKODA.VIN}`, () => HttpResponse.json({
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
  expect((await screen.findByTestId('result-energy', {}, { timeout: 2500 })).textContent).toContain('4.3 kWh');
  expect(screen.queryByTestId('result-no-charge-needed')).toBeNull();

  fireEvent.change(target, { target: { value: '85' } });
  await screen.findByTestId('result-no-charge-needed');
  expect(screen.queryByTestId('result-start')).toBeNull();
});

it.each([
  { method: 'pull-to-refresh', isMobile: true, enabled: true },
  { method: 'pull-to-refresh', isMobile: true, enabled: false },
  { method: 'header button', isMobile: false, enabled: true },
  { method: 'header button', isMobile: false, enabled: false },
])('$method refreshes prices and only requests the selected car if the proxy is deployed ($enabled)', async ({ isMobile, enabled }) => {
  vi.stubGlobal('matchMedia', () => ({ matches: isMobile, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  seedLinkedCar(enabled);
  let priceRequests = 0;
  let vehicleRequests = 0;
  server.use(
    http.get(`${API_BASE}/api/prices`, () => {
      priceRequests++;
      return HttpResponse.json(getMockApiResponse('DK1'));
    }),
    http.get(`${VEHICLE_PROXY_URL}/v1/vehicles/:vin`, () => {
      vehicleRequests++;
      const first = vehicleRequests === 1;
      return HttpResponse.json({
        vehicle: {
          vin: MOCK_SKODA.VIN,
          charging: {
            status: {
              state: first ? 'CHARGING' : 'CHARGING_INTERRUPTED',
              battery: { stateOfChargeInPercent: first ? 45 : 55 },
            },
            settings: { targetStateOfChargeInPercent: first ? 80 : 90 },
          },
        },
      });
    }),
  );

  render(<App />, { wrapper: createQueryWrapper() });
  await screen.findByTestId('result-start');
  if (enabled) {
    expect(await screen.findByRole('button', { name: 'Charging' })).toBeTruthy();
    expect(screen.getByTestId('skoda-vehicle-summary').textContent).toContain('45 %');
    expect(screen.queryByRole('button', { name: 'Use Škoda values in plan' })).toBeNull();
    fireEvent.change(screen.getByTestId('start-percent-input'), { target: { value: '40' } });
    fireEvent.change(screen.getByTestId('end-percent-input'), { target: { value: '70' } });
    fireEvent.change(screen.getByTestId('earliest-time-picker'), { target: { value: '14:30' } });
  }

  if (isMobile) {
    expect(screen.queryByTestId('header-refresh-button')).toBeNull();
    pullToRefresh();
    await waitFor(() => expect(screen.queryByText('Refreshing...')).toBeNull(), { timeout: 2500 });
  } else {
    const refreshButton = screen.getByRole('button', { name: 'Refresh' });
    fireEvent.click(refreshButton);
    expect(refreshButton.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(refreshButton);
    await waitFor(() => expect(refreshButton.getAttribute('aria-busy')).toBe('false'), { timeout: 2500 });
  }
  await waitFor(() => expect(priceRequests).toBe(2));
  if (enabled) {
    const status = await screen.findByRole('button', { name: 'Charging interrupted' });
    fireEvent.click(status);
    expect(await screen.findByText('Charging interrupted')).toBeTruthy();
    fireEvent.keyDown(status, { key: 'Escape' });
    expect(screen.getByTestId('skoda-vehicle-summary').textContent).toContain('55 %');
    const start = screen.getByTestId<HTMLInputElement>('start-percent-input');
    const end = screen.getByTestId<HTMLInputElement>('end-percent-input');
    expect(start.value).toBe('40');
    expect(end.value).toBe('70');

    fireEvent.click(screen.getByRole('button', { name: 'Use Škoda values in plan' }));
    expect(start.value).toBe('55');
    expect(end.value).toBe('90');
    expect(screen.getByTestId<HTMLInputElement>('earliest-time-picker').value).toBe('14:30');
    expect(screen.queryByRole('button', { name: 'Use Škoda values in plan' })).toBeNull();
    await waitFor(() => expect(screen.getByTestId('result-energy').textContent).toContain('29.9 kWh'), { timeout: 2500 });
  }
  expect(vehicleRequests).toBe(enabled ? 2 : 0);
}, 10000);

it('keeps the planned target if Škoda only supplies the battery level', async () => {
  seedLinkedCar();
  server.use(http.get(`${VEHICLE_PROXY_URL}/v1/vehicles/${MOCK_SKODA.VIN}`, () => HttpResponse.json({
    vehicle: {
      vin: MOCK_SKODA.VIN,
      charging: { status: { battery: { stateOfChargeInPercent: 55 } } },
    },
  })));

  render(<App />, { wrapper: createQueryWrapper() });
  await screen.findByTestId('skoda-vehicle-summary');
  const start = screen.getByTestId<HTMLInputElement>('start-percent-input');
  const end = screen.getByTestId<HTMLInputElement>('end-percent-input');
  fireEvent.change(start, { target: { value: '40' } });
  fireEvent.change(end, { target: { value: '50' } });

  fireEvent.click(screen.getByRole('button', { name: 'Use Škoda values in plan' }));
  expect(start.value).toBe('55');
  expect(end.value).toBe('50');
  await screen.findByTestId('result-no-charge-needed');
  expect(screen.queryByTestId('skoda-at-charge-limit')).toBeNull();
});

it('credits Claude and OpenAI Codex in the About dialog', async () => {
  stubLocalStorage({});
  render(<App />, { wrapper: createQueryWrapper() });
  fireEvent.click(screen.getByTestId('about-button'));

  expect(await screen.findByRole('link', { name: 'Claude' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'OpenAI Codex' })).toBeTruthy();
});
