import React, { useState } from 'react';

import { Button, Divider, Text, tokens } from '@fluentui/react-components';
import { useTranslation } from 'react-i18next';

import { Stack } from '@/components/ui';
import { type Car, useCars } from '@/contexts';
import { useVolvoEnabled } from '@/hooks';

import { VolvoVehiclePicker } from './VolvoVehiclePicker';

export const VolvoLinkSection: React.FC<{ car: Car }> = ({ car }) => {
  const { t } = useTranslation();
  const enabled = useVolvoEnabled();
  const { updateCar } = useCars();
  const [picking, setPicking] = useState(false);
  if (!enabled && !car.volvoVin) return null;
  return (
    <Stack gap={tokens.spacingVerticalS} data-testid="volvo-link-section">
      <Divider />
      <Text weight="semibold">{t('volvo.account')}</Text>
      {car.volvoVin && <Text size={200}>{t('volvo.linked', { vin: car.volvoVin })}</Text>}
      {enabled && picking && <VolvoVehiclePicker initialVin={car.volvoVin} onSelect={vin => {
        updateCar(car.id, { volvoVin: vin });
        setPicking(false);
      }} />}
      <Stack horizontal gap={tokens.spacingHorizontalS} wrap>
        {enabled && (
          <Button onClick={() => setPicking(!picking)} data-testid="volvo-link-button">
            {picking ? t('common.cancel') : t(car.volvoVin ? 'volvo.changeLink' : 'volvo.link')}
          </Button>
        )}
        {car.volvoVin && (
          <Button appearance="subtle" onClick={() => {
            updateCar(car.id, { volvoVin: undefined });
            setPicking(false);
          }}>
            {t('volvo.unlink')}
          </Button>
        )}
      </Stack>
    </Stack>
  );
};
