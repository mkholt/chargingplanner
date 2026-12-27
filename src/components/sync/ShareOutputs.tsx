import { useEffect, useRef, useState } from 'react';

import { Button, Text, tokens } from '@fluentui/react-components';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';

import { Stack } from '@/components/ui';
import { createHostedShare, formatShareableUrl, formatSyncCode, type HostedShare } from '@/utils';

import { CopyableOutput } from './CopyableOutput';

type ShareState = { status: 'idle' | 'creating' | 'unavailable' | 'expired' } | { status: 'ready'; share: HostedShare };

export function ShareOutputs({ encoded, exportCode }: { encoded: string; exportCode: string | null }) {
  const { t } = useTranslation();
  const [state, setState] = useState<ShareState>({ status: 'idle' });
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const share = state.status === 'ready' ? state.share : null;
  useEffect(() => {
    if (!share) return;
    const timer = setTimeout(() => setState({ status: 'expired' }), Math.max(0, share.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [share]);

  const create = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setState({ status: 'creating' });
    try {
      const share = await createHostedShare(encoded, exportCode, controller.signal);
      if (!controller.signal.aborted) setState({ status: 'ready', share });
    } catch {
      if (!controller.signal.aborted) setState({ status: 'unavailable' });
    }
  };

  const fallbackUrl = state.status === 'unavailable' ? formatShareableUrl(encoded) : null;

  return (
    <Stack gap={tokens.spacingHorizontalL}>
      {share ? (
        <>
          <Stack align="center" gap={tokens.spacingHorizontalS}>
            <QRCodeSVG
              value={share.url}
              title={t('sync.qrCode')}
              size={224}
              marginSize={4}
              style={{ maxWidth: '100%', height: 'auto' }}
            />
            <Text size={200}>{t('sync.hostedShareExpiry')}</Text>
            {exportCode && <Text size={200}>{t('sync.shareCodeSeparately')}</Text>}
          </Stack>
          <CopyableOutput key={share.url} value={share.url} label={t('sync.link')} copyLabel={t('sync.copyLink')} />
        </>
      ) : (
        <Stack gap={tokens.spacingHorizontalS}>
          <Button appearance="primary" onClick={create} disabled={state.status === 'creating'}>
            {t(state.status === 'creating' ? 'sync.generating' : 'sync.createHostedShare')}
          </Button>
          {state.status === 'unavailable' && <Text size={200} role="status">{t('sync.hostedShareUnavailable')}</Text>}
          {state.status === 'expired' && <Text size={200} role="status">{t('sync.hostedShareExpired')}</Text>}
          {fallbackUrl && (
            <CopyableOutput value={fallbackUrl} label={t('sync.textLink')} copyLabel={t('sync.copyLink')} />
          )}
        </Stack>
      )}
      <CopyableOutput value={formatSyncCode(encoded)} label={t('sync.code')} copyLabel={t('sync.copyCode')} testId="sync-code-output" />
    </Stack>
  );
}
