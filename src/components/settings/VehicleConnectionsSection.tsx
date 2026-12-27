import React, { useState } from 'react';

import { Button, Spinner, Text, tokens } from '@fluentui/react-components';
import { PlugConnected20Regular } from '@fluentui/react-icons';
import { useTranslation } from 'react-i18next';

import { Stack } from '@/components/ui';
import { VolvoAccountSection } from '@/components/volvo';
import { useVehicleProxy } from '@/contexts';

import { SkodaVaultSection } from './SkodaVaultSection';

/** Proxy availability is deployment-wide. Each owner still links their own car. */
export const VehicleConnectionsSection: React.FC = () => {
  const { t } = useTranslation();
  const { capabilities, checking, checkConnection } = useVehicleProxy();
  const [result, setResult] = useState<boolean | null>(null);
  const skoda = capabilities?.providers.includes('skoda');

  const handleTest = async () => {
    setResult(null);
    setResult(await checkConnection());
  };

  return (
    <Stack gap={tokens.spacingHorizontalXL} style={{ maxWidth: 600 }}>
      <Stack gap={tokens.spacingHorizontalM} data-testid="vehicle-connections-settings">
        <Text weight="semibold">{t('vehicleConnections.title')}</Text>
        <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
          {t('vehicleConnections.description')}
        </Text>
        <Stack horizontal gap={tokens.spacingHorizontalS} align="center" wrap>
          <Button
            icon={checking ? <Spinner size="tiny" /> : <PlugConnected20Regular />}
            onClick={() => void handleTest()}
            disabled={checking}
            data-testid="vehicle-proxy-test-button"
          >
            {t('vehicleConnections.testConnection')}
          </Button>
          {result !== null && !checking && (
            <Text
              size={200}
              role="status"
              style={{ color: result ? tokens.colorPaletteGreenForeground1 : tokens.colorPaletteRedForeground1 }}
              data-testid="vehicle-proxy-test-result"
              data-result={result ? 'ok' : 'failed'}
            >
              {t(result ? 'vehicleConnections.connectionOk' : 'vehicleConnections.connectionFailed')}
            </Text>
          )}
        </Stack>
      </Stack>
      {capabilities?.providers.includes('volvo') && <VolvoAccountSection />}
      {skoda && <SkodaVaultSection />}
    </Stack>
  );
};
