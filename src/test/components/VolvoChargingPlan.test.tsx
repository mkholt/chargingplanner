import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { VEHICLE_PROXY_URL } from '@/api';
import { VEHICLE_CAPABILITIES_URL } from '@/api/config';
import App from '@/App';
import { AppSettingsProvider, type Car } from '@/contexts';
import { server } from '@/test/mocks/server';
import { createQueryWrapper, stubLocalStorage } from '@/test/utils/testUtils';
import { LS_KEYS } from '@/utils';

const CONNECTION = 'x'.repeat(22);
const VIN = 'YV1TESTVN00000001';
const API = `${VEHICLE_PROXY_URL}/v1/volvo`;
const ENERGY = `${API}/vehicles/${VIN}/energy`;
const connectedCar: Car = { id: 'volvo-1', name: 'XC40', batterySize: 75, maxPower: 11, volvoVin: VIN };
const percentage = (field: 'start' | 'end') => screen.getByTestId<HTMLInputElement>(`${field}-percent-input`).value;

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  server.use(
    http.get(VEHICLE_CAPABILITIES_URL, () => HttpResponse.json({ providers: ['skoda', 'volvo'] })),
    http.get(`${API}/session`, () => HttpResponse.json({ connectionId: CONNECTION })),
  );
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

const seed = (car?: Car) => stubLocalStorage({
  [LS_KEYS.CARS]: JSON.stringify({ cars: car ? [car] : [], selectedId: car?.id ?? null }),
});

it('prefills the plan from Volvo, then refreshes without overwriting manual edits', async () => {
  seed(connectedCar);
  let requests = 0;
  server.use(http.get(ENERGY, () => HttpResponse.json({ reading: {
    batteryPercent: ++requests === 1 ? 57 : 64, targetPercent: 82, connection: 'connected', updatedAt: '2026-12-27T10:00:00Z',
  } })));
  render(<AppSettingsProvider><App /></AppSettingsProvider>, { wrapper: createQueryWrapper() });

  expect((await screen.findByTestId('volvo-vehicle-summary')).textContent).toContain('Plugged in');
  expect(percentage('start')).toBe('57');
  expect(percentage('end')).toBe('82');
  fireEvent.change(screen.getByTestId('start-percent-input'), { target: { value: '50' } });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  await waitFor(() => expect(screen.getByTestId('volvo-vehicle-summary').textContent).toContain('64%'));
  expect(percentage('start')).toBe('50');
  fireEvent.click(screen.getByRole('button', { name: 'Use Volvo values in plan' }));
  expect(percentage('start')).toBe('64');
  expect(requests).toBe(2);
});

it('shows a throttled cache entry without silently applying it', async () => {
  seed(connectedCar);
  server.use(http.get(ENERGY, () => HttpResponse.json({
    reading: { batteryPercent: 77, targetPercent: 80, updatedAt: '2026-12-27T10:00:00Z' }, stale: true,
  })));
  render(<AppSettingsProvider><App /></AppSettingsProvider>, { wrapper: createQueryWrapper() });
  await screen.findByText('Volvo is limiting requests. Showing the last known reading.');
  expect(screen.getByText(/Battery reading from/)).toBeTruthy();
  expect(percentage('start')).toBe('20');
  fireEvent.click(screen.getByRole('button', { name: 'Use Volvo values in plan' }));
  expect(percentage('start')).toBe('77');
});

it('offers reconnection after Volvo access expires', async () => {
  seed(connectedCar);
  server.use(http.get(ENERGY, () => HttpResponse.json({ reading: { batteryPercent: 57 } })));
  render(<AppSettingsProvider><App /></AppSettingsProvider>, { wrapper: createQueryWrapper() });
  expect((await screen.findByTestId('volvo-vehicle-summary')).textContent).toContain('57%');

  server.use(
    http.get(ENERGY, () => new HttpResponse(null, { status: 401 })),
    http.get(`${API}/session`, () => HttpResponse.json({ connectionId: null })),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

  // The planner remounts when the session changes. Find the live button after refresh settles.
  await waitFor(() => expect(screen.getByTestId('header-refresh-button').getAttribute('aria-busy')).toBe('false'));
  const getReconnect = () => within(screen.getByTestId('volvo-vehicle-status'))
    .getByRole('button', { name: 'Sign in again to read Volvo data' });
  await waitFor(() => expect(getReconnect()).toBeTruthy());
  expect(screen.queryByTestId('volvo-vehicle-summary')).toBeNull();
  fireEvent.click(getReconnect());
  expect(await screen.findByTestId('volvo-sign-in')).toBeTruthy();
});

it('returns to the Cars tab after sign-in and lets the owner add an accessible VIN', async () => {
  seed();
  window.history.replaceState(null, '', '/?volvo=connected');
  server.use(
    http.get(`${API}/vehicles`, () => HttpResponse.json({ vehicles: [VIN] })),
    http.get(ENERGY, () => HttpResponse.json({ reading: { batteryPercent: 61, targetPercent: 80 } })),
  );
  render(<AppSettingsProvider><App /></AppSettingsProvider>, { wrapper: createQueryWrapper() });
  expect(await screen.findByText('Volvo account connected. Add a Volvo or edit a car to link it.')).toBeTruthy();
  expect(window.location.search).toBe('');
  fireEvent.click(await screen.findByTestId('add-volvo-car-card'));
  const picker = await screen.findByRole('combobox', { name: 'Choose a Volvo by VIN' });
  expect(within(picker).getByRole('option', { name: VIN })).toBeTruthy();
  fireEvent.change(picker, { target: { value: VIN } });
  fireEvent.click(screen.getByTestId('volvo-link-submit'));
  fireEvent.click(screen.getByTestId('save-car-button'));
  expect((await screen.findByTestId('volvo-vehicle-summary')).textContent).toContain('61%');
  expect(JSON.parse(localStorage.getItem(LS_KEYS.CARS)!).cars[0]).toMatchObject({ volvoVin: VIN });
});

it('hides experimental Volvo from ordinary Settings visitors', async () => {
  seed();
  server.use(http.get(VEHICLE_CAPABILITIES_URL, () => HttpResponse.json({ providers: ['skoda', 'volvo'], volvoPreview: true })));
  render(<AppSettingsProvider><App /></AppSettingsProvider>, { wrapper: createQueryWrapper() });
  fireEvent.click(screen.getByTestId('settings-button'));
  await screen.findByTestId('add-skoda-car-card');
  expect(screen.queryByTestId('add-volvo-car-card')).toBeNull();
  fireEvent.click(screen.getByTestId('tab-app'));
  await screen.findByTestId('vehicle-connections-settings');
  expect(screen.queryByTestId('volvo-sign-in')).toBeNull();
});

it('opts in with a link and remembers the preference across the Volvo sign-in redirect', async () => {
  seed();
  server.use(
    http.get(VEHICLE_CAPABILITIES_URL, () => HttpResponse.json({ providers: ['skoda', 'volvo'], volvoPreview: true })),
    http.get(`${API}/session`, () => HttpResponse.json({ connectionId: null })),
  );
  window.history.replaceState(null, '', '/?preview=volvo');
  const app = render(<AppSettingsProvider><App /></AppSettingsProvider>, { wrapper: createQueryWrapper() });
  fireEvent.click(screen.getByTestId('settings-button'));
  fireEvent.click(screen.getByTestId('tab-app'));
  await screen.findByTestId('volvo-sign-in');
  expect(window.location.search).toBe('');
  app.unmount();

  server.use(http.get(`${API}/session`, () => HttpResponse.json({ connectionId: CONNECTION })));
  window.history.replaceState(null, '', '/?volvo=connected');
  render(<AppSettingsProvider><App /></AppSettingsProvider>, { wrapper: createQueryWrapper() });
  await screen.findByText('Volvo account connected. Add a Volvo or edit a car to link it.');
  expect(await screen.findByTestId('add-volvo-car-card')).toBeTruthy();
});

it.each([
  { preview: 'off', providers: ['skoda', 'volvo'] },
  { preview: 'volvo', providers: ['skoda'] },
])('keeps Volvo hidden with preview=$preview and providers=$providers', async ({ preview, providers }) => {
  seed();
  localStorage.setItem(LS_KEYS.VOLVO_PREVIEW, 'true');
  window.history.replaceState(null, '', `/?preview=${preview}`);
  server.use(http.get(VEHICLE_CAPABILITIES_URL, () => HttpResponse.json({ providers, volvoPreview: true })));
  render(<AppSettingsProvider><App /></AppSettingsProvider>, { wrapper: createQueryWrapper() });
  fireEvent.click(screen.getByTestId('settings-button'));
  await screen.findByTestId('add-skoda-car-card');
  expect(screen.queryByTestId('add-volvo-car-card')).toBeNull();
  if (preview === 'off') expect(localStorage.getItem(LS_KEYS.VOLVO_PREVIEW)).toBeNull();
});
