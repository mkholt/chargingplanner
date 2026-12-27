import React, { useCallback, useEffect, useState } from 'react';

import {
  Button,
  FluentProvider,
  Spinner,
  Title3,
  tokens,
  Tooltip,
  webDarkTheme,
} from '@fluentui/react-components';
import { ArrowSync20Regular, Settings20Regular } from '@fluentui/react-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { AppFooter, ErrorBoundary, InputForm, LanguageSelector, PriceAreaToggle, PullToRefresh, Results, Stack } from '@/components';
import { SettingsPane } from '@/components/settings';
import { SyncLinkHandler } from '@/components/sync';
import {
  CarsProvider,
  PriceSettingsProvider,
  SettingsUIProvider,
  VehicleProxyProvider,
  SkodaVaultProvider,
  useCars,
  usePriceSettings,
  useSettingsUI,
} from '@/contexts';
import { type FormInput, skodaQueryKeys, useIsMobile, usePricesQuery, useVolvoSession, volvoQueryKeys } from '@/hooks';

const AppContent: React.FC = () => {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  // Settings UI state from context
  const { isOpen: settingsOpen, openSettings, toggleSettings } = useSettingsUI();
  const [volvoSignIn, setVolvoSignIn] = useState<'connected' | 'failed' | null>(() => {
    const result = new URLSearchParams(window.location.search).get('volvo');
    return result === 'connected' || result === 'failed' ? result : null;
  });
  useEffect(() => {
    if (!volvoSignIn) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('volvo');
    window.history.replaceState(window.history.state, '', url);
    openSettings(volvoSignIn === 'connected' ? 'cars' : 'app');
  }, [openSettings, volvoSignIn]);
  const dismissVolvoSignIn = () => setVolvoSignIn(null);
  const mobileSettingsOpen = isMobile && settingsOpen;

  // Get car selection from context
  const { selectedCarId, selectedCar } = useCars();
  const { data: volvoConnectionId } = useVolvoSession();
  const inputKey = selectedCar?.volvoVin
    ? `${selectedCarId}:${selectedCar.volvoVin}:${volvoConnectionId ?? ''}`
    : selectedCarId ?? 'no-car';

  // Get aggregation settings from context
  const { resolved: priceSettings } = usePriceSettings();

  // Fetch price data using TanStack Query
  const { data: priceResult, isError, error, refresh: refreshPrices, dataUpdatedAt } = usePricesQuery();
  const queryClient = useQueryClient();
  const priceData = priceResult?.data;
  const priceError = isError ? error : null;

  const [isRefreshing, setIsRefreshing] = useState(false);
  const refresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await Promise.all([
        refreshPrices(),
        selectedCarId && queryClient.refetchQueries(
          { queryKey: skodaQueryKeys.forCar(selectedCarId), type: 'active' },
          { cancelRefetch: false },
        ),
        selectedCarId && queryClient.refetchQueries(
          { queryKey: volvoQueryKeys.forCar(selectedCarId), type: 'active' },
          { cancelRefetch: false },
        ),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Track form input
  const [formInput, setFormInput] = useState<FormInput | null>(null);

  const handleSubmit = useCallback((input: FormInput) => {
    setFormInput(input);
  }, []);

  // Keep the planner mounted while showing the separate mobile settings screen.
  const mainContent = (
    <div
      style={{
        minHeight: '100vh',
        display: mobileSettingsOpen ? 'none' : 'flex',
        flexDirection: 'column',
        width: '100vw',
      }}
    >
      <Stack horizontal align="center" gap={tokens.spacingHorizontalM} style={{ margin: tokens.spacingHorizontalL }}>
        <img
          src="/ev-charging-logo.svg"
          alt={t('logoAlt')}
          style={{
            width: 40,
            height: 40,
            borderRadius: tokens.borderRadiusLarge,
            background: tokens.colorNeutralBackground2
          }}
        />
        <Title3 as="h1" data-testid="app-title" style={{ margin: 0, fontSize: 'clamp(1rem, 4vw, 1.25rem)', flex: 1 }}>
          {t('appTitle')}
        </Title3>
        <LanguageSelector />
        {!isMobile && (
          <Tooltip content={t('common.refresh')} relationship="label">
            <Button
              appearance="subtle"
              icon={isRefreshing ? <Spinner size="tiny" /> : <ArrowSync20Regular />}
              onClick={refresh}
              disabledFocusable={isRefreshing}
              aria-busy={isRefreshing}
              data-testid="header-refresh-button"
            />
          </Tooltip>
        )}
        <Tooltip content={t('common.settings')} relationship="label">
          <Button
            appearance="subtle"
            icon={<Settings20Regular />}
            onClick={toggleSettings}
            aria-label={t('common.settings')}
            data-testid="settings-button"
          />
        </Tooltip>
      </Stack>
      <Stack
        horizontal={!isMobile}
        wrap
        gap={tokens.spacingHorizontalM}
        align={isMobile ? 'stretch' : 'flex-start'}
        style={{
          flex: 1,
          width: '100%',
          padding: `0 ${tokens.spacingHorizontalL} ${tokens.spacingHorizontalL} ${tokens.spacingHorizontalL}`,
          boxSizing: 'border-box',
        }}
      >
        <div style={{ flex: isMobile ? '0 0 auto' : '1 1 320px', maxWidth: isMobile ? '100%' : 400 }}>
          <InputForm
            key={inputKey}
            selectedCar={selectedCar}
            onSubmit={handleSubmit}
          />
        </div>
        <div style={{ flex: isMobile ? '1 1 auto' : '2 1 400px', maxWidth: '100%', minWidth: 0 }}>
          {settingsOpen ? (
            !isMobile && <SettingsPane volvoSignIn={volvoSignIn} dismissVolvoSignIn={dismissVolvoSignIn} />
          ) : (
            <>
              {/* Show price area toggle only when no supplier is selected */}
              {priceSettings.priceAreaSource === 'manual' && (
                <div style={{ marginBottom: tokens.spacingHorizontalM }}>
                  <PriceAreaToggle />
                </div>
              )}
              <Results
                formInput={formInput}
                priceData={priceData}
                priceError={priceError}
                dataUpdatedAt={dataUpdatedAt}
              />
            </>
          )}
        </div>
      </Stack>
      <AppFooter />
    </div>
  );

  return (
    <FluentProvider theme={webDarkTheme}>
      <ErrorBoundary>
        <PullToRefresh onRefresh={refresh} disabled={!isMobile || mobileSettingsOpen}>
          {mainContent}
        </PullToRefresh>
        {mobileSettingsOpen && <SettingsPane volvoSignIn={volvoSignIn} dismissVolvoSignIn={dismissVolvoSignIn} />}
        <SyncLinkHandler />
      </ErrorBoundary>
    </FluentProvider>
  );
};

// Wrap with all providers
const App: React.FC = () => (
  <CarsProvider>
    <VehicleProxyProvider>
      <SkodaVaultProvider>
        <PriceSettingsProvider>
          <SettingsUIProvider>
            <AppContent />
          </SettingsUIProvider>
        </PriceSettingsProvider>
      </SkodaVaultProvider>
    </VehicleProxyProvider>
  </CarsProvider>
);

export default App;
