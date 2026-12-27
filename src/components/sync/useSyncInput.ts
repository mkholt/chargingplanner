import { useCallback, useEffect, useRef, useState } from 'react';

import { type HostedShareReference, openHostedShare, parseAnyFormat, parseHostedShare, type SyncData, WrongShareCodeError } from '@/utils';

type Preview = { data: SyncData; exportCode?: string };
type InputError = 'parseError' | 'hostedShareReadFailed' | 'wrongShareCode';

/** Shared by pasted/scanned imports and imports opened from a link. */
export function useSyncInput() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [lockedShare, setLockedShare] = useState<HostedShareReference | null>(null);
  const [error, setError] = useState<InputError | null>(null);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const reset = useCallback(() => {
    request.current?.abort();
    setPreview(null);
    setLockedShare(null);
    setError(null);
    setPending(false);
  }, []);

  const load = useCallback(async (read: (signal: AbortSignal) => Promise<Preview | null>, errorKey: InputError) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError(null);
    try {
      const result = await read(controller.signal);
      if (controller.signal.aborted) return;
      if (!result || (!result.data.cars.length && !result.data.settings)) {
        setError(errorKey);
        return;
      }
      setLockedShare(null);
      setPreview(result);
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(error instanceof WrongShareCodeError && errorKey === 'hostedShareReadFailed' ? 'wrongShareCode' : errorKey);
      }
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }, []);

  const open = useCallback((reference: HostedShareReference, exportCode = '') => load(async signal => {
    try {
      return {
        data: await openHostedShare(reference, exportCode, signal),
        exportCode: reference.key ? undefined : exportCode,
      };
    } catch (error) {
      // An embedded key cannot be corrected in the UI; report an invalid share instead.
      if (reference.key && error instanceof WrongShareCodeError) return null;
      throw error;
    }
  }, 'hostedShareReadFailed'), [load]);

  const accept = useCallback((value: string) => {
    reset();
    const share = parseHostedShare(value);
    if (share?.key) void open(share);
    else if (share) setLockedShare(share);
    else void load(async () => {
      const data = await parseAnyFormat(value);
      return data ? { data } : null;
    }, 'parseError');
  }, [load, open, reset]);

  return { preview, lockedShare, error, pending, accept, open, reset };
}
