import { useState } from 'react';

import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Field, Input } from '@fluentui/react-components';
import { useTranslation } from 'react-i18next';

import { ErrorText } from '@/components/ui';

export function HostedShareCodeDialog({ error, pending, onSubmit, onClose }: {
  error: string | null;
  pending: boolean;
  onSubmit: (code: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');

  return (
    <Dialog open onOpenChange={(_, data) => !data.open && onClose()}>
      <DialogSurface>
        <form onSubmit={event => {
          event.preventDefault();
          if (code.trim() && !pending) onSubmit(code);
        }}>
          <DialogBody>
            <DialogTitle>{t('sync.openHostedShare')}</DialogTitle>
            <DialogContent>
              <Field label={t('skoda.sync.exportCode')} hint={t('sync.enterShareCode')}>
                <Input type="password" autoComplete="off" value={code} onChange={(_, data) => setCode(data.value)} />
              </Field>
              <ErrorText message={error} />
            </DialogContent>
            <DialogActions>
              <Button onClick={onClose}>{t('common.cancel')}</Button>
              <Button type="submit" appearance="primary" disabled={!code.trim() || pending}>
                {t('sync.openHostedShare')}
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  );
}
