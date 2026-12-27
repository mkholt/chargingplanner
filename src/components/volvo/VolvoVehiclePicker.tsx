import React, { useId, useState } from 'react';

import { Button, Label, Select, Spinner, Text, tokens } from '@fluentui/react-components';
import { useTranslation } from 'react-i18next';

import { VolvoProxyError } from '@/api';
import { ErrorText, Stack } from '@/components/ui';
import { useVolvoSession, useVolvoVehicles } from '@/hooks';

import { VolvoConnectButton } from './VolvoAccountSection';

/** Select only from vehicles the server obtained using this browser's Volvo account. */
export const VolvoVehiclePicker: React.FC<{
  initialVin?: string;
  onSelect: (vin: string) => void;
}> = ({ initialVin = '', onSelect }) => {
  const { t } = useTranslation();
  const session = useVolvoSession();
  const cars = useVolvoVehicles();
  const [vin, setVin] = useState(initialVin);
  const selectId = useId();
  const available = cars.data?.includes(vin) === true;
  if (session.data === null) return <VolvoConnectButton />;
  if (session.isError || cars.isError) {
    return <ErrorText message={cars.error instanceof VolvoProxyError && cars.error.status === 429
      ? t('volvo.rateLimited') : t('volvo.unavailable')} />;
  }
  if (session.isPending || cars.isPending) return <Spinner size="tiny" label={t('volvo.checking')} />;
  if (!cars.data?.length) return <Text size={200}>{t('volvo.noVehicles')}</Text>;
  return (
    <Stack gap={tokens.spacingVerticalS} align="start">
      <Label htmlFor={selectId}>{t('volvo.chooseVehicle')}</Label>
      <Select id={selectId} value={available ? vin : ''} onChange={(_, data) => setVin(data.value)} data-testid="volvo-car-select">
        <option value="" disabled>{t('volvo.chooseVehicle')}</option>
        {cars.data.map(vin => <option key={vin} value={vin}>{vin}</option>)}
      </Select>
      <Button appearance="primary" disabled={!available} onClick={() => onSelect(vin)} data-testid="volvo-link-submit">
        {t('volvo.useVehicle')}
      </Button>
    </Stack>
  );
};
