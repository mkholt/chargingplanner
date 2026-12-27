import { Checkbox, Text, tokens } from '@fluentui/react-components';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';

import { SkodaExportOptions } from '@/components/skoda';
import { Stack } from '@/components/ui';
import type { Car, PriceSettings } from '@/contexts';
import { useSkodaAccessExport, useSyncExport } from '@/hooks';

import { ShareOutputs } from './ShareOutputs';

type Props = { cars: Car[]; priceSettings?: PriceSettings | null };

export function ExportSection({ cars, priceSettings }: Props) {
  const { t } = useTranslation();
  const [includeSettings, setIncludeSettings] = useState(true);
  const settings = priceSettings && (priceSettings.supplier || priceSettings.company) ? priceSettings : null;
  const skoda = useSkodaAccessExport(cars);
  const settingsToExport = includeSettings ? settings : null;
  const hasSelection = cars.length > 0 || settingsToExport !== null;
  const prepared = useSyncExport(cars, settingsToExport, skoda.access, hasSelection && skoda.ready);

  if (!cars.length && !settings) return <Text size={200}>{t('sync.noDataToExport')}</Text>;
  const exportCode = Object.keys(skoda.access).length ? skoda.exportCode : null;

  return (
    <Stack gap={tokens.spacingHorizontalL}>
      {settings && (
        <Checkbox
          checked={includeSettings}
          onChange={(_, data) => setIncludeSettings(data.checked === true)}
          label={t('sync.includeElectricity')}
        />
      )}
      <SkodaExportOptions state={skoda} />
      {!hasSelection && <Text size={200}>{t('sync.noDataToExport')}</Text>}
      {hasSelection && prepared.status === 'preparing' && skoda.ready && <Text size={200}>{t('sync.generating')}</Text>}
      {prepared.status === 'tooLarge' && <Text data-testid="sync-export-too-large">{t('sync.exportTooLarge')}</Text>}
      {prepared.status === 'failed' && <Text role="alert">{t('sync.exportFailed')}</Text>}
      {prepared.status === 'ready' && (
        <ShareOutputs key={prepared.encoded} encoded={prepared.encoded} exportCode={exportCode} />
      )}
    </Stack>
  );
}
