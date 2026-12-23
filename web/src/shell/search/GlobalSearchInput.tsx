import type { RefObject } from 'react';
import { CircleXIcon, Loader2Icon, SearchIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
import { ChromeKbd, chromeText } from '@/shell/chromeUi';
import {
  parseCommandSelectionKey,
  resolveCommandSelection,
} from '@/shell/workspace/commandPaletteModel';
import type { SearchScope } from './SearchCategoryFilter';
import { searchPlaceholderForMode } from './globalSearchMode';
import type { productModeForPathname } from '@/lib/navigation/productMode';

type ProductMode = ReturnType<typeof productModeForPathname>;

export interface GlobalSearchInputProps {
  inputRef: RefObject<HTMLInputElement | null>;
  q: string;
  scopeFilter: SearchScope;
  productMode: ProductMode;
  listboxId: string;
  activeOptionId: string | null;
  searchPending: boolean;
  visibleCount: number;
  onChangeQuery: (value: string) => void;
  onClearQuery: () => void;
  onChooseScope: (scope: SearchScope) => void;
  onMoveSelection: (updater: (current: number) => number) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export function GlobalSearchInput({
  inputRef,
  q,
  scopeFilter,
  productMode,
  listboxId,
  activeOptionId,
  searchPending,
  visibleCount,
  onChangeQuery,
  onClearQuery,
  onChooseScope,
  onMoveSelection,
  onSubmit,
  onClose,
}: GlobalSearchInputProps) {
  return (
    <div className="command-palette__search flex shrink-0 items-center gap-2.5 border-b border-edge ps-4 pe-1.5 sm:pe-3">
      <span
        className={cn(
          'grid size-4 shrink-0 place-items-center',
          q.trim() ? 'text-ink' : 'text-ink3',
        )}
      >
        <SearchIcon className="h-4 w-4" aria-hidden />
      </span>
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => onChangeQuery(e.target.value)}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          if (e.key === 'Backspace' && q === '' && scopeFilter !== 'all') {
            e.preventDefault();
            onChooseScope('all');
            return;
          }
          const selectionKey = parseCommandSelectionKey(e.key);
          if (selectionKey) {
            e.preventDefault();
            onMoveSelection((s) => resolveCommandSelection(s, visibleCount, selectionKey));
          } else if ((e.key === 'Home' || e.key === 'End') && visibleCount > 0) {
            e.preventDefault();
            onMoveSelection(() => (e.key === 'Home' ? 0 : visibleCount - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            onSubmit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
        }}
        placeholder={searchPlaceholderForMode(productMode)}
        className={cn(
          'command-palette__input w-full min-w-0 bg-transparent py-3.5 text-ink outline-none placeholder:text-ink3 selection:bg-accent/20',
          chromeText.base,
        )}
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-expanded="true"
        {...(activeOptionId ? { 'aria-activedescendant': activeOptionId } : {})}
        aria-label="Search"
      />
      {searchPending ? (
        <Loader2Icon className="size-3.5 shrink-0 text-ink2 motion-safe:animate-spin" aria-hidden />
      ) : null}
      <div className="flex shrink-0 items-center gap-1">
        {q.length > 0 ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onClearQuery}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            aria-label="Clear search"
          >
            <CircleXIcon className="size-5" aria-hidden />
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          onClick={onClose}
          aria-label="Close search"
          aria-keyshortcuts="Escape"
          className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <XIcon className="size-5 sm:hidden" aria-hidden />
          <ChromeKbd className="command-palette__esc hidden sm:inline-flex">esc</ChromeKbd>
        </button>
      </div>
    </div>
  );
}
