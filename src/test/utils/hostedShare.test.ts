import type { Car } from '@/contexts';
import {
  createHostedShare,
  encodeSyncData,
  generateExportCode,
  openAccess,
  openHostedShare,
  parseHostedShare,
  sealAccess,
  WrongShareCodeError,
} from '@/utils';

const ID = '1234567890123456789012';
const VIN = 'TMBJJ7NE8L0123456';
const TOKEN = 'private-skoda-token';
const CAR: Car = { id: 'one', name: 'Enyaq', batterySize: 77, maxPower: 11 };

function mockRelay() {
  let ciphertext: string;
  const fetch = vi.fn(async (path: string, { body }: RequestInit) => {
    const request = JSON.parse(String(body));
    if (path === '/api/sync/shares') {
      expect(Object.keys(request)).toEqual(['ciphertext']);
      ciphertext = request.ciphertext;
      return Response.json({ id: ID, expiresInSeconds: 600 }, { status: 201 });
    }
    expect(path).toBe('/api/sync/shares/read');
    expect(request).toEqual({ id: ID });
    return Response.json({ ciphertext });
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, ciphertext: () => ciphertext };
}

afterEach(() => vi.unstubAllGlobals());

it('uses a fragment key for non-Škoda shares and only uploads ciphertext', async () => {
  const relay = mockRelay();
  const signal = new AbortController().signal;
  const encoded = await encodeSyncData([CAR]);
  const share = await createHostedShare(encoded, null, signal);
  const reference = parseHostedShare(share.url)!;
  expect(share.url).not.toContain(encoded);
  expect(reference.key).toHaveLength(24);
  expect(relay.ciphertext()).not.toContain(encoded);
  const imported = await openHostedShare(reference, '', signal);
  expect(imported.cars[0].name).toBe(CAR.name);
  expect(parseHostedShare(`https://another.example/#share=${ID}.${reference.key}`)).toBeNull();
});

it('encrypts the full Škoda export with the code, keeps the code out of the URL, and preserves sealed access', async () => {
  const relay = mockRelay();
  const signal = new AbortController().signal;
  const code = generateExportCode();
  const sealed = await sealAccess({ vin: VIN, token: TOKEN }, code);
  const car = { ...CAR, skoda: { vin: VIN, expiresAt: '2099-01-01T00:00:00.000Z', proxyUrl: '/api/skoda', token: TOKEN } };
  const encoded = await encodeSyncData([car], null, { [car.id]: sealed });
  const share = await createHostedShare(encoded, code, signal);
  expect(new URL(share.url).hash).toBe(`#share=${ID}`);
  expect(relay.ciphertext()).not.toContain(encoded);
  expect(relay.ciphertext()).not.toContain(VIN);
  const reference = parseHostedShare(share.url)!;
  await expect(openHostedShare(reference, generateExportCode(), signal)).rejects.toBeInstanceOf(WrongShareCodeError);
  const opened = await openHostedShare(reference, code.toLowerCase().replace(/-/g, ' '), signal);
  await expect(openAccess(opened.cars[0].skoda!.sealedToken!, code, VIN)).resolves.toBe(TOKEN);
});

it('rejects an HTML response from a static deployment', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html></html>')));
  await expect(createHostedShare(await encodeSyncData([CAR]), null, new AbortController().signal)).rejects.toThrow();
});
