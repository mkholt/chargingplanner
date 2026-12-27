import React from 'react';

import {
  Button, Popover, PopoverSurface, PopoverTrigger, Spinner, Text, tokens, Tooltip,
} from '@fluentui/react-components';
import {
  ArrowImport20Regular, BatteryCharge20Regular, BatterySaver20Regular,
  BatteryWarning20Regular, FlashFlow20Regular, PlugConnected20Regular, PlugDisconnected20Regular, Target16Regular, VehicleCar20Regular,
} from '@fluentui/react-icons';
import { useTranslation } from 'react-i18next';

import { SkodaProxyError } from '@/api';
import { Stack } from '@/components/ui';
import { type Car, useSkodaProxy, useSkodaVault } from '@/contexts';
import { useSkodaVehicleQuery } from '@/hooks';

import { SkodaLinkStatusText } from './SkodaLinkStatusText';
import { SkodaUnlockForm } from './SkodaUnlockForm';

const containerStyle: React.CSSProperties = {
  borderRadius: tokens.borderRadiusMedium,
  background: tokens.colorNeutralBackground3,
  marginBottom: tokens.spacingVerticalM,
};

const iconButtonStyle: React.CSSProperties = { minWidth: 44, minHeight: 44, flexShrink: 0 };

const chargingStateEntries = [
  ['CONNECT_CABLE', 'skoda.vehicle.chargingState.connectCable', PlugDisconnected20Regular],
  ['CHARGING', 'skoda.vehicle.chargingState.charging', BatteryCharge20Regular],
  ['CONSERVING', 'skoda.vehicle.chargingState.conserving', BatterySaver20Regular],
  ['READY_FOR_CHARGING', 'skoda.vehicle.chargingState.ready', PlugConnected20Regular],
  ['DISCHARGING', 'skoda.vehicle.chargingState.discharging', FlashFlow20Regular],
  ['CHARGING_INTERRUPTED', 'skoda.vehicle.chargingState.interrupted', BatteryWarning20Regular],
] as const;
const chargingStates = new Map(chargingStateEntries.map(([state, label, Icon]) => [state as string, { label, Icon }]));

/** Live battery state of the selected car, shown above the charging inputs */
export const SkodaVehicleStatus: React.FC<{ car: Car | null; onApplyToPlan?: () => void }> = ({ car, onApplyToPlan }) => {
  const { t } = useTranslation();
  const { baseUrl } = useSkodaProxy();
  const { isProtected, isUnlocked, unlockSkipped, skipUnlock } = useSkodaVault();
  const { data, error, isEnabled, isLoading } = useSkodaVehicleQuery(car);

  if (!baseUrl || !car?.skoda) return null;

  const renderContent = () => {
    const padded = (content: React.ReactNode) => (
      <div style={{ padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}` }}>{content}</div>
    );
    if (isProtected && !isUnlocked) {
      return padded(unlockSkipped
        ? <SkodaLinkStatusText car={car} />
        : <SkodaUnlockForm prompt={t('skoda.vault.unlockPrompt', { name: car.name })} onSkip={skipUnlock} />);
    }
    if (isLoading) return padded(<Spinner size="tiny" label={t('skoda.vehicle.loading')} labelPosition="after" />);
    if (error) {
      const relink = error instanceof SkodaProxyError && error.requiresRelink;
      return padded(
        <Text size={200} style={{ color: tokens.colorPaletteRedForeground1 }} data-testid="skoda-vehicle-error">
          {relink ? t('skoda.vehicle.relink') : t('skoda.vehicle.error')}
        </Text>
      );
    }
    const status = data?.charging?.status;
    const battery = status?.battery;
    const soc = battery?.stateOfChargeInPercent;
    const rangeMeters = battery?.remainingCruisingRangeInMeters;
    const chargingState = status?.state ? chargingStates.get(status.state) : undefined;
    const target = data?.charging?.settings?.targetStateOfChargeInPercent;
    if (soc === undefined && !chargingState && target === undefined) return padded(<SkodaLinkStatusText car={car} />);
    return (
      <Stack horizontal align="center" gap={tokens.spacingHorizontalXS} wrap
        style={{ minHeight: 44, paddingInline: tokens.spacingHorizontalS }}>
        <Stack horizontal align="center" gap={tokens.spacingHorizontalXS} style={{ flex: '1 0 auto' }}>
          <VehicleCar20Regular />
          {soc !== undefined && (
            <Text size={200} weight="semibold" data-testid="skoda-vehicle-summary">
              {rangeMeters === undefined
                ? t('skoda.vehicle.summaryNoRange', { soc })
                : t('skoda.vehicle.summary', { soc, range: Math.round(rangeMeters / 1000) })}
            </Text>
          )}
        </Stack>
        {target !== undefined && (
          <Stack horizontal align="center" gap={tokens.spacingHorizontalXXS}
            style={{ color: tokens.colorNeutralForeground3, whiteSpace: 'nowrap' }}>
            <Target16Regular />
            <Text size={200} role="img" aria-label={t('skoda.vehicle.chargeLimit', { target })}
              title={t('skoda.vehicle.chargeLimit', { target })} data-testid="skoda-vehicle-charge-limit">
              {t('skoda.vehicle.summaryNoRange', { soc: target })}
            </Text>
          </Stack>
        )}
        {chargingState && (
          <Popover withArrow openOnHover>
            <PopoverTrigger disableButtonEnhancement>
              <Button appearance="subtle" icon={<chargingState.Icon />} aria-label={t(chargingState.label)}
                data-testid="skoda-vehicle-charging-state" style={iconButtonStyle} />
            </PopoverTrigger>
            <PopoverSurface>{t(chargingState.label)}</PopoverSurface>
          </Popover>
        )}
        {isEnabled && onApplyToPlan && (
          <Tooltip content={t('skoda.vehicle.useInPlan')} relationship="label">
            <Button appearance="subtle" icon={<ArrowImport20Regular />} onClick={onApplyToPlan}
              style={{ ...iconButtonStyle, color: tokens.colorBrandForeground1 }} />
          </Tooltip>
        )}
      </Stack>
    );
  };

  return (
    <div style={containerStyle} data-testid="skoda-vehicle-status">
      {renderContent()}
    </div>
  );
};
