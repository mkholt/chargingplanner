import React, { useState } from 'react';

import { Button, Text, tokens } from '@fluentui/react-components';
import { Delete20Regular, Edit20Regular } from '@fluentui/react-icons';
import { useTranslation } from 'react-i18next';

import { SkodaLinkSection, SkodaLinkStatusText } from '@/components/skoda';
import { SelectableCard } from '@/components/ui';
import { VolvoLinkSection } from '@/components/volvo';
import { type Car, useCars } from '@/contexts';
import { DEFAULT_TARGET_PERCENT } from '@/utils/constants';

import { CarForm } from './CarForm';
import { type CarFormState, isCarFormValid, toCarProfile } from './carFormState';

/** Slugify a car name for use in data-testid */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

type Props = {
  car: Car;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
};

export const CarCard: React.FC<Props> = ({
  car,
  isSelected,
  onSelect,
  onDelete,
}) => {
  const { t } = useTranslation();
  const { updateCar } = useCars();
  const [formState, setFormState] = useState<CarFormState | null>(null);

  const handleStartEdit = () => {
    setFormState({
      name: car.name,
      batterySize: car.batterySize,
      maxPower: car.maxPower,
      defaultTargetPercent: String(car.defaultTargetPercent ?? DEFAULT_TARGET_PERCENT),
    });
  };

  const handleSave = () => {
    if (!formState || !isCarFormValid(formState)) return;
    updateCar(car.id, toCarProfile(formState));
    setFormState(null);
  };

  if (formState) {
    return (
      <CarForm
        state={formState}
        onChange={setFormState}
        onSave={handleSave}
        onCancel={() => setFormState(null)}
        saveLabel={t('common.save')}
      >
        {!car.volvoVin && <SkodaLinkSection car={car} />}
        {!car.skoda && <VolvoLinkSection car={car} />}
      </CarForm>
    );
  }

  return (
    <SelectableCard
      isSelected={isSelected}
      onClick={onSelect}
      data-testid={`car-card-${slugify(car.name)}`}
      horizontal
      padding={`${tokens.spacingHorizontalS} ${tokens.spacingHorizontalM}`}
      gap={tokens.spacingHorizontalM}
      style={{ alignItems: 'center', flex: 'none' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
        <Text weight="semibold" style={{ color: tokens.colorNeutralForeground1 }} data-testid="car-name">
          {car.name}
        </Text>
        <SkodaLinkStatusText car={car} />
        {car.volvoVin && <Text size={200}>{t('volvo.linkedLabel')}</Text>}
      </div>
      <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
        {car.batterySize} kWh · {car.maxPower} kW
      </Text>
      <Button
        size="small"
        appearance="subtle"
        onClick={(e) => {
          e.stopPropagation();
          handleStartEdit();
        }}
        style={{ minWidth: 28, minHeight: 28, padding: 0 }}
        icon={<Edit20Regular />}
        aria-label={t('cars.editCar')}
        data-testid="edit-car-button"
      />
      <Button
        size="small"
        appearance="subtle"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        style={{ minWidth: 28, minHeight: 28, padding: 0 }}
        icon={<Delete20Regular />}
        aria-label={t('cars.deleteCar')}
        data-testid="delete-car-button"
      />
    </SelectableCard>
  );
};
