import { useEffect } from 'react';

import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle } from '@fluentui/react-components';
import { useTranslation } from 'react-i18next';

import { HostedShareCodeDialog } from './HostedShareCodeDialog';
import { SyncImportFlow } from './SyncImportFlow';
import { useSyncInput } from './useSyncInput';

/** Import a link opened from a phone's camera, on load or in an already open tab. */
export function SyncLinkHandler() {
  const { t } = useTranslation();
  const { accept, reset, preview, lockedShare, error, pending, open } = useSyncInput();

  useEffect(() => {
    let disposed = false;
    const importFromHash = () => {
      if (disposed || !/^#(?:sync|share)=/.test(window.location.hash)) return;
      const url = window.location.href;
      // Remove secrets from the address bar before opening the export.
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      accept(url);
    };
    // Let StrictMode clean up its first effect before consuming the fragment.
    queueMicrotask(importFromHash);
    window.addEventListener('hashchange', importFromHash);
    return () => {
      disposed = true;
      window.removeEventListener('hashchange', importFromHash);
    };
  }, [accept]);

  return (
    <>
      {lockedShare && (
        <HostedShareCodeDialog
          key={lockedShare.id}
          error={error ? t(`sync.${error}`) : null}
          pending={pending}
          onSubmit={code => void open(lockedShare, code)}
          onClose={reset}
        />
      )}
      {error && !lockedShare && (
        <Dialog open onOpenChange={(_, data) => !data.open && reset()}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>{t('sync.import')}</DialogTitle>
              <DialogContent>{t(`sync.${error}`)}</DialogContent>
              <DialogActions><Button onClick={reset}>{t('common.close')}</Button></DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
      <SyncImportFlow data={preview?.data ?? null} exportCode={preview?.exportCode} onDone={reset} />
    </>
  );
}
