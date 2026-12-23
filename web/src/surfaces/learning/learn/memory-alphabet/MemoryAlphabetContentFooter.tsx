import { useRef, type ChangeEvent } from 'react';
import { DownloadIcon, PrinterIcon, UploadIcon } from 'lucide-react';
import type { StudioText } from './memoryAlphabetContentModel';

interface MemoryAlphabetContentFooterProps {
  t: StudioText;
  canSave: boolean;
  requiresPro: boolean;
  disabled: boolean;
  onDownload: () => void;
  /** Flushes open drafts; false keeps the file chooser closed. */
  onBeforeRestore: () => boolean;
  onImport: (event: ChangeEvent<HTMLInputElement>) => void;
  onPrint: () => void;
}

/** Backup, restore and print actions under the studio. */
export function MemoryAlphabetContentFooter({
  t,
  canSave,
  requiresPro,
  disabled,
  onDownload,
  onBeforeRestore,
  onImport,
  onPrint,
}: MemoryAlphabetContentFooterProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <footer className="mas-footer">
      <div className="mas-clip">
        <strong>{t.backupHint}</strong>
        <p>{canSave ? t.privacy : requiresPro ? t.proNotice : t.guestDetail}</p>
      </div>
      <div className="mas-footer-actions">
        <button
          tabIndex={disabled ? -1 : 0}
          className="mas-button"
          disabled={disabled}
          onClick={onDownload}
        >
          <DownloadIcon aria-hidden />
          {t.backup}
        </button>
        <button
          tabIndex={disabled ? -1 : 0}
          className="mas-button"
          disabled={disabled}
          onClick={() => {
            if (onBeforeRestore()) fileRef.current?.click();
          }}
        >
          <UploadIcon aria-hidden />
          {t.restore}
        </button>
        <button
          tabIndex={disabled ? -1 : 0}
          className="mas-button"
          disabled={disabled}
          onClick={onPrint}
        >
          <PrinterIcon aria-hidden />
          {t.print}
        </button>
        <input
          id="alphabet-restore-file"
          name="alphabet-restore-file"
          type="file"
          accept="application/json,.json"
          ref={fileRef}
          onChange={onImport}
          hidden
          aria-label={t.restore}
        />
      </div>
    </footer>
  );
}
