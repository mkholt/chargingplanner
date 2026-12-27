import React from 'react';

import { Button, Spinner, Text, tokens } from '@fluentui/react-components';
import { useTranslation } from 'react-i18next';

import { startVolvoSignIn } from '@/api';
import { ErrorText, Stack } from '@/components/ui';
import { useAsyncAction, useVolvoDisconnect, useVolvoSession } from '@/hooks';

export const VolvoConnectButton: React.FC = () => {
  const { t } = useTranslation();
  const { run, pending, error } = useAsyncAction();
  return (
    <Stack gap={tokens.spacingVerticalXS} align="start">
      <Button onClick={() => void run(startVolvoSignIn)} disabled={pending} data-testid="volvo-sign-in">
        {t('volvo.signIn')}
      </Button>
      <ErrorText message={error ? t('volvo.signInFailed') : null} />
    </Stack>
  );
};

export const VolvoAccountSection: React.FC = () => {
  const { t } = useTranslation();
  const session = useVolvoSession();
  const disconnect = useVolvoDisconnect();
  return (
    <Stack gap={tokens.spacingVerticalS} align="start" data-testid="volvo-account">
      <Text weight="semibold">{t('volvo.account')}</Text>
      <Text size={200}>{t('volvo.readOnly')}</Text>
      {session.isPending && session.isFetching && <Spinner size="tiny" label={t('volvo.checking')} />}
      {session.isError && <ErrorText message={t('volvo.unavailable')} />}
      {session.data && (
        <>
          <Text size={200}>{t('volvo.accountConnected')}</Text>
          <Button disabled={disconnect.isPending} onClick={() => disconnect.mutate()} data-testid="volvo-disconnect">
            {t('volvo.disconnect')}
          </Button>
          <ErrorText message={disconnect.isError ? t('volvo.unavailable') : null} />
        </>
      )}
      {session.data === null && <VolvoConnectButton />}
    </Stack>
  );
};
