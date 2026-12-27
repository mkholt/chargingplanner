import React, { useState } from 'react';

import { Button, Card, Text, tokens } from '@fluentui/react-components';
import { useTranslation } from 'react-i18next';

import { Stack } from '@/components/ui';
import { VolvoVehiclePicker } from '@/components/volvo';
import { useCars } from '@/contexts';

import { CarForm } from './CarForm';
import { DEFAULT_CAR_FORM, isCarFormValid, toCarProfile } from './carFormState';

export const AddVolvoCarForm: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { t } = useTranslation();
  const { addCar, setSelectedCarId } = useCars();
  const [vin, setVin] = useState<string>();
  const [form, setForm] = useState(DEFAULT_CAR_FORM);
  if (vin) {
    return (
      <CarForm
        state={form}
        onChange={setForm}
        onSave={() => {
          if (!isCarFormValid(form)) return;
          const car = addCar({ ...toCarProfile(form), volvoVin: vin });
          setSelectedCarId(car.id);
          onDone();
        }}
        onCancel={onDone}
        saveLabel={t('cars.addCar')}
        autoFocus
      >
        <Text size={200}>{t('volvo.checkDetails')}</Text>
      </CarForm>
    );
  }
  return (
    <Card data-testid="add-volvo-car-form">
      <Stack gap={tokens.spacingVerticalM} align="start">
        <Text weight="semibold">{t('volvo.addCar')}</Text>
        <VolvoVehiclePicker onSelect={vin => {
          setForm({ ...DEFAULT_CAR_FORM, name: `Volvo ${vin.slice(-6)}` });
          setVin(vin);
        }} />
        <Button appearance="subtle" onClick={onDone}>{t('common.cancel')}</Button>
      </Stack>
    </Card>
  );
};
