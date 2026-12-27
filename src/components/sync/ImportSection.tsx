import React, { useState } from 'react';

import {
  Button,
  Tab,
  TabList,
  Text,
  Textarea,
  tokens,
} from '@fluentui/react-components';
import {
  Camera20Regular,
  ClipboardPaste20Regular,
} from '@fluentui/react-icons';
import { useTranslation } from 'react-i18next';

import { HostedShareCodeDialog } from './HostedShareCodeDialog';
import { QRCodeScanner } from './QRCodeScanner';
import { SyncImportFlow } from './SyncImportFlow';
import { useSyncInput } from './useSyncInput';

type ImportTab = 'scan' | 'paste';

export const ImportSection: React.FC = () => {
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState<ImportTab>('paste');
  const [pasteValue, setPasteValue] = useState('');
  const { accept, reset, preview, lockedShare, error, pending, open } = useSyncInput();

  const handleImportDone = () => {
    reset();
    setPasteValue('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacingHorizontalM }}>
      <TabList
        selectedValue={activeTab}
        onTabSelect={(_, data) => setActiveTab(data.value as ImportTab)}
        size="small"
      >
        <Tab value="paste" icon={<ClipboardPaste20Regular />}>{t('sync.paste')}</Tab>
        <Tab value="scan" icon={<Camera20Regular />}>{t('sync.scanQr')}</Tab>
      </TabList>

      {activeTab === 'paste' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacingHorizontalS }}>
          <Textarea
            value={pasteValue}
            onChange={(_, data) => setPasteValue(data.value)}
            placeholder={t('sync.pastePlaceholder')}
            resize="vertical"
            rows={3}
            data-testid="sync-paste-input"
          />
          <Button
            appearance="primary"
            onClick={() => accept(pasteValue)}
            disabled={!pasteValue.trim() || pending}
            data-testid="sync-import-button"
          >
            {t('sync.importButton')}
          </Button>
        </div>
      )}

      {activeTab === 'scan' && (
        <QRCodeScanner onScan={accept} />
      )}

      {error && !lockedShare && (
        <div
          style={{
            padding: tokens.spacingHorizontalM,
            background: tokens.colorPaletteRedBackground1,
            borderRadius: tokens.borderRadiusLarge,
            color: tokens.colorPaletteRedForeground1,
          }}
        >
          <Text size={200}>{t(`sync.${error}`)}</Text>
        </div>
      )}

      {lockedShare && (
        <HostedShareCodeDialog
          key={lockedShare.id}
          error={error ? t(`sync.${error}`) : null}
          pending={pending}
          onSubmit={code => void open(lockedShare, code)}
          onClose={reset}
        />
      )}
      <SyncImportFlow data={preview?.data ?? null} exportCode={preview?.exportCode} onDone={handleImportDone} />
    </div>
  );
};
