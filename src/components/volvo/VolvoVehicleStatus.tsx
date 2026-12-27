import React from 'react';

import { Button, Spinner, Text, tokens } from '@fluentui/react-components';
import { useTranslation } from 'react-i18next';

import { VolvoProxyError } from '@/api';
import { Stack } from '@/components/ui';
import { useSettingsUI } from '@/contexts';
import { type useVolvoVehicle } from '@/hooks';

type Props = ReturnType<typeof useVolvoVehicle> & { onApply?: () => void };

export const VolvoVehicleStatus: React.FC<Props> = ({ data, pending, error, needsSignIn, enabled, onApply }) => {
  const { t, i18n } = useTranslation();
  const { openSettings } = useSettingsUI();
  if (!enabled) return null;
  const reading = data?.reading;
  const hasReading = reading && (reading.batteryPercent !== undefined || reading.targetPercent !== undefined || reading.connection !== undefined);
  const timestamp = reading?.updatedAt ? new Date(reading.updatedAt).toLocaleString(i18n.resolvedLanguage) : null;
  const warning = error instanceof VolvoProxyError
    ? error.status === 429 ? 'volvo.rateLimited' : error.status === 403 || error.status === 404 ? 'volvo.vehicleUnavailable' : 'volvo.unavailable'
    : 'volvo.unavailable';
  return (
    <Stack gap={tokens.spacingVerticalXS} align="start" style={{ marginBottom: tokens.spacingVerticalM }} data-testid="volvo-vehicle-status">
      {pending && <Spinner size="tiny" label={t('volvo.checking')} />}
      {needsSignIn ? (
        <Button appearance="subtle" onClick={() => openSettings('app')}>{t('volvo.reconnect')}</Button>
      ) : (
        <>
          {hasReading && (
            <Text size={200} data-testid="volvo-vehicle-summary">
              {[
                reading.batteryPercent !== undefined ? t('volvo.battery', { value: reading.batteryPercent }) : null,
                reading.targetPercent !== undefined ? t('volvo.target', { value: reading.targetPercent }) : null,
                reading.connection ? t(`volvo.connection.${reading.connection}`) : null,
              ].filter(Boolean).join(' · ')}
            </Text>
          )}
          {timestamp && <Text size={200}>{t('volvo.updated', { timestamp })}</Text>}
          {data?.stale && <Text size={200} role="status">{t('volvo.stale')}</Text>}
          {error && <Text size={200} role="status">{t(warning)}</Text>}
          {data && !hasReading && !error && <Text size={200}>{t('volvo.noReading')}</Text>}
          {onApply && <Button size="small" onClick={onApply}>{t('volvo.apply')}</Button>}
        </>
      )}
    </Stack>
  );
};
