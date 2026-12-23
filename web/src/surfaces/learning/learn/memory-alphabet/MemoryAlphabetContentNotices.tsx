import { BookAIcon, RotateCcwIcon } from 'lucide-react';
import type { MemoryAlphabetChoiceApi } from '@/store/user-prefs/memoryAlphabetPrefs';
import type { StudioText } from './memoryAlphabetContentModel';

interface MemoryAlphabetContentNoticesProps {
  t: StudioText;
  prefs: Pick<MemoryAlphabetChoiceApi, 'isSignedIn' | 'saveStatus' | 'hasGuestDraft' | 'error'>;
  requiresPro: boolean;
  /** Editing is off or a load/save is in flight. */
  actionsDisabled: boolean;
  impersonating: boolean;
  onImportGuestDraft: () => void;
  onRetry: () => void;
  importError: string;
  status: string;
  canUndo: boolean;
  onUndo: () => void;
  confirmUndo: boolean;
  onCancelUndo: () => void;
  onConfirmUndo: () => void;
}

/** Account notes, save errors, the status line with Undo and its confirmation. */
export function MemoryAlphabetContentNotices({
  t,
  prefs,
  requiresPro,
  actionsDisabled,
  impersonating,
  onImportGuestDraft,
  onRetry,
  importError,
  status,
  canUndo,
  onUndo,
  confirmUndo,
  onCancelUndo,
  onConfirmUndo,
}: MemoryAlphabetContentNoticesProps) {
  return (
    <>
      {!prefs.isSignedIn && prefs.saveStatus !== 'loading' ? (
        <p className="mas-clip">{requiresPro ? t.proNotice : t.guest}</p>
      ) : null}
      {prefs.isSignedIn && prefs.hasGuestDraft ? (
        <div className="mas-account-note">
          <BookAIcon aria-hidden />
          <div>
            <strong>{t.draft}</strong>
            <p>{t.draftDetail}</p>
          </div>
          <button
            tabIndex={actionsDisabled ? -1 : 0}
            className="mas-button"
            disabled={actionsDisabled}
            onClick={onImportGuestDraft}
          >
            {t.importDraft}
          </button>
        </div>
      ) : null}

      {prefs.saveStatus === 'error' ? (
        <div className="mas-error" role="alert">
          <span>{prefs.error || t.saveError}</span>
          <button
            tabIndex={impersonating ? -1 : 0}
            className="mas-button"
            disabled={impersonating}
            onClick={onRetry}
          >
            {t.retry}
          </button>
        </div>
      ) : null}
      {importError ? (
        <p className="mas-error" role="alert">
          {importError}
        </p>
      ) : null}
      {status || canUndo ? (
        <div className="mas-status" role="status">
          {status}
          {canUndo ? (
            <button tabIndex={actionsDisabled ? -1 : 0} onClick={onUndo} disabled={actionsDisabled}>
              <RotateCcwIcon aria-hidden />
              {t.undo}
            </button>
          ) : null}
        </div>
      ) : null}

      {confirmUndo ? (
        <div className="mas-reset" role="group" aria-label={t.undoStoryConfirm}>
          <p>{t.undoStoryConfirm}</p>
          <button tabIndex={0} className="mas-button" onClick={onCancelUndo}>
            {t.cancel}
          </button>
          <button
            tabIndex={actionsDisabled ? -1 : 0}
            className="mas-button"
            disabled={actionsDisabled}
            onClick={onConfirmUndo}
          >
            {t.undoDiscard}
          </button>
        </div>
      ) : null}
    </>
  );
}
