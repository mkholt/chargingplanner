import React, { useState } from 'react';

import { useSyncImport } from '@/hooks';
import type { SyncData } from '@/utils';

import { CarImportResultDialog } from './CarImportResultDialog';
import { ImportPreviewDialog } from './ImportPreviewDialog';
import { SkodaAccessImportDialog } from './SkodaAccessImportDialog';

type Props = {
  /** Parsed sync data to import; null while there is nothing to import */
  data: SyncData | null;
  /** Already entered to decrypt a hosted share. Reuse it for the selected sealed tokens. */
  exportCode?: string;
  /** The preview was confirmed or dismissed */
  onDone: () => void;
};

/** Import preview, Škoda access and result dialogs for one import */
export const SyncImportFlow: React.FC<Props> = ({ data, exportCode, onDone }) => {
  const [verifiedCode, setVerifiedCode] = useState<string>();
  const {
    existingCarNames,
    confirmImport,
    importResult,
    closeResult,
    pendingAccessCount,
    completeAccess,
    skipAccess,
  } = useSyncImport();

  const handleConfirm = (selectedCarIndices: number[], importSettings: boolean) => {
    if (!data) return;
    const hasPendingAccess = confirmImport(data, selectedCarIndices, importSettings);
    setVerifiedCode(hasPendingAccess ? exportCode : undefined);
    onDone();
  };

  return (
    <>
      <ImportPreviewDialog
        open={data !== null}
        onClose={onDone}
        onConfirm={handleConfirm}
        syncData={data}
        existingCarNames={existingCarNames}
      />

      {pendingAccessCount > 0 && (
        <SkodaAccessImportDialog
          open
          verifiedCode={verifiedCode}
          onSubmit={async code => {
            await completeAccess(code);
            setVerifiedCode(undefined);
          }}
          onSkip={() => {
            skipAccess();
            setVerifiedCode(undefined);
          }}
        />
      )}

      <CarImportResultDialog
        open={importResult !== null && pendingAccessCount === 0}
        onClose={closeResult}
        result={importResult}
      />
    </>
  );
};
