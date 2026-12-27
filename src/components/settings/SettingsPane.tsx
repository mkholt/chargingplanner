import React, { useLayoutEffect, useRef, useState } from 'react';

import {
  Button,
  Card,
  Divider,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  Tab,
  TabList,
  Text,
  tokens,
} from '@fluentui/react-components';
import {
  Dismiss20Regular,
  Flash20Regular,
  Settings20Regular,
  Share20Regular,
  VehicleCar20Regular,
} from '@fluentui/react-icons';
import { useTranslation } from 'react-i18next';

import { SyncPanel } from '@/components/sync';
import { type SettingsTab, usePriceSettings, useSettingsUI, useVehicleProxy } from '@/contexts';
import { useIsMobile } from '@/hooks';

import { AggregationSection } from './AggregationSection';
import { AppSettingsSection } from './AppSettingsSection';
import { CarsSection } from './CarsSection';
import { CompanySection } from './CompanySection';
import { SupplierSection } from './SupplierSection';
import { VehicleConnectionsSection } from './VehicleConnectionsSection';

const settingsTabs = [
  { value: 'cars', icon: <VehicleCar20Regular /> },
  { value: 'electricity', icon: <Flash20Regular /> },
  { value: 'sync', icon: <Share20Regular /> },
  { value: 'app', icon: <Settings20Regular /> },
] as const;

export const SettingsPane: React.FC<{
  volvoSignIn?: 'connected' | 'failed' | null;
  dismissVolvoSignIn?: () => void;
}> = ({ volvoSignIn, dismissVolvoSignIn }) => {
  const { t } = useTranslation();
  const { activeTab, setActiveTab, closeSettings } = useSettingsUI();
  const { clearAll: clearPriceSettings, refetchIfStale } = usePriceSettings();
  const { capabilities } = useVehicleProxy();
  const isMobile = useIsMobile();
  const tabContainerRef = useRef<HTMLDivElement>(null);
  const fullTabListRef = useRef<HTMLDivElement>(null);
  const [labelsFit, setLabelsFit] = useState(false);

  useLayoutEffect(() => {
    const container = tabContainerRef.current;
    const fullTabList = fullTabListRef.current;
    if (!isMobile || !container || !fullTabList) return;

    const measure = () => {
      setLabelsFit(fullTabList.getBoundingClientRect().width <= container.getBoundingClientRect().width);
    };
    measure();
    // Watch both widths so changes to the viewport, language, or font are picked up.
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(fullTabList);
    return () => observer.disconnect();
  }, [isMobile]);

  const handleTabSelect = (_: unknown, data: { value: unknown }) => {
    const tab = data.value as SettingsTab;
    setActiveTab(tab);
    // Refetch supplier/company data when entering the electricity tab (if stale)
    if (tab === 'electricity') {
      refetchIfStale();
    }
  };

  return (
    <Card
      data-testid="settings-pane"
      style={{
        padding: tokens.spacingHorizontalL,
        background: tokens.colorNeutralBackground2,
        border: `1px solid ${tokens.colorNeutralStroke1}`,
        overflow: 'hidden',
        minWidth: 0,
        ...(isMobile && { position: 'fixed', inset: 0, overflowY: 'auto', border: 0, borderRadius: 0 }),
      }}
    >
      {/* Header with title and Done button */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: tokens.spacingHorizontalM,
        }}
      >
        <Text size={500} weight="semibold">
          {t('settings.title')}
        </Text>
        <Button
          appearance="subtle"
          icon={<Dismiss20Regular />}
          onClick={closeSettings}
          autoFocus={isMobile}
          data-testid="done-button"
        >
          {t('settings.closeButton')}
        </Button>
      </div>

      {volvoSignIn && (
        <MessageBar intent={volvoSignIn === 'connected' ? 'success' : 'error'} style={{ marginBottom: tokens.spacingVerticalM }}>
          <MessageBarBody>{t(volvoSignIn === 'connected' ? 'volvo.chooseAfterSignIn' : 'volvo.signInFailed')}</MessageBarBody>
          <MessageBarActions containerAction={<Button appearance="transparent" icon={<Dismiss20Regular />}
            aria-label={t('common.close')} onClick={dismissVolvoSignIn} />} />
        </MessageBar>
      )}

      {/* Tab navigation */}
      <div ref={tabContainerRef} style={{ position: 'relative', marginBottom: tokens.spacingHorizontalL }}>
        {isMobile && (
          // Measure the fully labeled row without affecting layout or keyboard navigation.
          <div inert aria-hidden="true" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', visibility: 'hidden' }}>
            <TabList ref={fullTabListRef} size="small" selectedValue={activeTab} style={{ width: 'max-content' }}>
              {settingsTabs.map(({ value, icon }) => (
                <Tab key={value} value={value} icon={icon}>{t(`settings.tabs.${value}`)}</Tab>
              ))}
            </TabList>
          </div>
        )}
        <TabList selectedValue={activeTab} onTabSelect={handleTabSelect} size={isMobile ? 'small' : 'medium'}>
          {settingsTabs.map(({ value, icon }) => (
            <Tab key={value} value={value} icon={icon} aria-label={t(`settings.tabs.${value}`)} data-testid={`tab-${value}`}>
              {(!isMobile || labelsFit || activeTab === value) && t(`settings.tabs.${value}`)}
            </Tab>
          ))}
        </TabList>
      </div>

      {/* Tab content */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacingHorizontalL }}>
        {activeTab === 'cars' && (
          <CarsSection />
        )}

        {activeTab === 'electricity' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacingHorizontalXL }}>
            <SupplierSection />
            <Divider />
            <CompanySection />
            <Divider />
            <AggregationSection />
          </div>
        )}

        {activeTab === 'sync' && <SyncPanel />}

        {activeTab === 'app' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacingHorizontalXL }}>
            <AppSettingsSection />
            {!!capabilities?.providers.length && (
              <>
                <Divider />
                <VehicleConnectionsSection />
              </>
            )}
          </div>
        )}
      </div>

      {/* Footer with Clear Settings button (only on electricity tab) */}
      {activeTab === 'electricity' && (
        <div style={{ marginTop: tokens.spacingHorizontalL }}>
          <Button
            appearance="secondary"
            onClick={clearPriceSettings}
            data-testid="clear-settings-button"
          >
            {t('settings.clearSettings')}
          </Button>
        </div>
      )}
    </Card>
  );
};
