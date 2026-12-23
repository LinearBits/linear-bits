import { ArrowRightIcon, SearchIcon } from 'lucide-react';
import type { StudioText } from './memoryAlphabetContentModel';

interface MemoryAlphabetContentLibraryFooterProps {
  t: StudioText;
  empty: boolean;
  onClearSearch: () => void;
  onNextEmpty: () => void;
  nextDisabled: boolean;
  resetDisabled: boolean;
  confirmReset: boolean;
  onConfirmResetChange: (confirm: boolean) => void;
  onReset: () => void;
}

/** The empty-search notice, next-gap and reset actions, and the reset confirmation. */
export function MemoryAlphabetContentLibraryFooter({
  t,
  empty,
  onClearSearch,
  onNextEmpty,
  nextDisabled,
  resetDisabled,
  confirmReset,
  onConfirmResetChange,
  onReset,
}: MemoryAlphabetContentLibraryFooterProps) {
  return (
    <>
      {empty ? (
        <div className="mas-empty">
          <SearchIcon aria-hidden />
          <p>{t.empty}</p>
          <button tabIndex={0} className="mas-button" onClick={onClearSearch}>
            {t.clearSearch}
          </button>
        </div>
      ) : null}
      <div className="mas-library-footer">
        <button
          tabIndex={nextDisabled ? -1 : 0}
          type="button"
          className="mas-text-button"
          onClick={onNextEmpty}
          disabled={nextDisabled}
        >
          {t.next}
          <ArrowRightIcon aria-hidden="true" />
        </button>
        <button
          tabIndex={resetDisabled ? -1 : 0}
          className="mas-text-button"
          disabled={resetDisabled}
          onClick={() => onConfirmResetChange(true)}
        >
          {t.reset}
        </button>
      </div>
      {confirmReset ? (
        <div className="mas-reset" role="group" aria-label={t.resetConfirm}>
          <div>
            <strong>{t.resetConfirm}</strong>
            <p>{t.resetDetail}</p>
          </div>
          <button tabIndex={0} className="mas-button" onClick={() => onConfirmResetChange(false)}>
            {t.cancel}
          </button>
          <button tabIndex={0} className="mas-button" onClick={onReset}>
            {t.confirm}
          </button>
        </div>
      ) : null}
    </>
  );
}
