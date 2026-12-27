import { fireEvent, render, screen } from '@testing-library/react';

import { ShareOutputs } from '@/components/sync/ShareOutputs';

const ENCODED = 'abc123';
const ID = '1234567890123456789012';

afterEach(() => vi.unstubAllGlobals());

it('keeps the text share available when temporary sharing fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
  render(<ShareOutputs encoded={ENCODED} exportCode={null} />);

  expect(screen.getByTestId('sync-code-output')).toHaveProperty('value', `EV:${ENCODED}`);
  fireEvent.click(screen.getByRole('button', { name: 'Create temporary link and QR code' }));
  expect(await screen.findByText(/Temporary sharing is unavailable/)).toBeTruthy();
  expect(screen.getByLabelText('Text link (does not expire)')).toHaveProperty('value', expect.stringContaining(`#sync=${ENCODED}`));
  expect(screen.getByTestId('sync-code-output')).toHaveProperty('value', `EV:${ENCODED}`);
});

it('shows a compact QR and the same temporary link when creation succeeds', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ id: ID, expiresInSeconds: 600 }, { status: 201 })));
  render(<ShareOutputs encoded={ENCODED} exportCode={null} />);

  fireEvent.click(screen.getByRole('button', { name: 'Create temporary link and QR code' }));
  expect(await screen.findByText('This link expires 10 minutes after creation.')).toBeTruthy();
  expect(screen.getByTitle('QR Code')).toBeTruthy();
  expect(screen.getByLabelText('Link')).toHaveProperty('value', expect.stringContaining(`#share=${ID}.`));
});
