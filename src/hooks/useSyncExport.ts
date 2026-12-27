import { useEffect, useState } from 'react';

import type { Car, PriceSettings } from '@/contexts';
import { encodeSyncData, type SkodaAccessExport, SyncDataTooLargeError } from '@/utils';

type Result = { status: 'ready'; encoded: string } | { status: 'tooLarge' | 'failed' };
type Prepared = { cars: Car[]; settings: PriceSettings | null; access: SkodaAccessExport; result: Result };

export function useSyncExport(cars: Car[], settings: PriceSettings | null, access: SkodaAccessExport, ready: boolean) {
  const [prepared, setPrepared] = useState<Prepared | null>(null);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const finish = (result: Result) => {
      if (!cancelled) setPrepared({ cars, settings, access, result });
    };
    void encodeSyncData(cars, settings, access).then(
      encoded => finish({ status: 'ready', encoded }),
      (error: unknown) => finish({ status: error instanceof SyncDataTooLargeError ? 'tooLarge' : 'failed' }),
    );
    return () => { cancelled = true; };
  }, [cars, settings, access, ready]);

  if (!ready || prepared?.cars !== cars || prepared.settings !== settings || prepared.access !== access) {
    return { status: 'preparing' } as const;
  }
  return prepared.result;
}
