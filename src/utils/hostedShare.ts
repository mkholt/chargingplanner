import { decodeSyncData } from './carSyncCodec';
import {
  EXPORT_PBES2_ITERATIONS,
  generateExportCode,
  normalizeExportCode,
  openWithPassword,
  sealWithPassword,
} from './skodaVaultCrypto';

const API = '/api/sync/shares';
const SHARE_HASH = /^#share=([A-Za-z0-9_-]{22})(?:\.([0-9A-HJKMNP-TV-Z]{24}))?$/;
const EXPORT_CODE = /^(?:[0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/;

export type HostedShare = { url: string; expiresAt: number };
export type HostedShareReference = { id: string; key?: string };

export class WrongShareCodeError extends Error {}

async function post(path: string, body: object, signal: AbortSignal) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
  });
  if (!response.ok) throw new Error('Share service unavailable');
  return response;
}

/** Encrypt on the sending device. Never upload the key or the unencrypted export. */
export async function createHostedShare(encoded: string, exportCode: string | null, signal: AbortSignal): Promise<HostedShare> {
  const key = exportCode ?? generateExportCode();
  const ciphertext = await sealWithPassword(encoded, key, EXPORT_PBES2_ITERATIONS);
  signal.throwIfAborted();
  const startedAt = Date.now();
  const response = await post(API, { ciphertext }, signal);
  const { id, expiresInSeconds } = await response.json();
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(id) || expiresInSeconds !== 600) {
    throw new Error('Invalid share response');
  }

  const url = new URL(window.location.href);
  url.search = '';
  // When sharing access, tell the recipient the same export code separately.
  url.hash = `share=${id}${exportCode ? '' : `.${key.replace(/-/g, '')}`}`;
  return { url: url.href, expiresAt: startedAt + expiresInSeconds * 1000 };
}

export function parseHostedShare(input: string): HostedShareReference | null {
  try {
    const url = new URL(input.trim());
    if (url.origin !== window.location.origin) return null;
    const match = SHARE_HASH.exec(url.hash);
    return match ? { id: match[1], key: match[2] } : null;
  } catch {
    return null;
  }
}

export async function openHostedShare(reference: HostedShareReference, exportCode: string, signal: AbortSignal) {
  const key = normalizeExportCode(reference.key ?? exportCode);
  if (!EXPORT_CODE.test(key)) throw new WrongShareCodeError();

  const response = await post(`${API}/read`, { id: reference.id }, signal);
  const { ciphertext } = await response.json();
  if (typeof ciphertext !== 'string' || ciphertext.length > 32 * 1024) throw new Error('Invalid share response');

  let encoded: unknown;
  try {
    encoded = await openWithPassword(ciphertext, key, EXPORT_PBES2_ITERATIONS);
  } catch {
    throw new WrongShareCodeError();
  }
  if (typeof encoded !== 'string') throw new Error('Invalid share payload');
  return decodeSyncData(encoded);
}
