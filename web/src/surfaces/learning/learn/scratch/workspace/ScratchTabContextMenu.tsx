import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  XIcon,
  XSquareIcon,
  CopyIcon,
  PinIcon,
  PinOffIcon,
  PencilIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  Columns2Icon,
  Columns3Icon,
  DownloadIcon,
  ClipboardCopyIcon,
  ArchiveIcon,
  ArchiveRestoreIcon,
  LayoutTemplateIcon,
} from 'lucide-react';
import { copyText } from '@/platform/clipboard';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import type { ScratchItem } from '@/store/persistence/multiScratchStore';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { plainTextFromNoteBlocks } from '@/store/persistence/scratchNoteBlocks';
import { DEFAULT_SCRATCH_NOTE_ID } from '../scratchNote';
import {
  confirmGuestScratchScope,
  deleteScratch,
  duplicateScratch,
  pinScratch,
  closeOtherScratches,
  moveScratch,
  exportScratchFile,
  openInPane,
  getColumnCount,
  getMultiScratches,
  getVisitScratchNote,
  scratchWithSavedNote,
  useVisitScratchNote,
} from '@/store/persistence/multiScratchStore';
import { firstMenuItem, onMenuArrowKeys } from './menuKeys';

const PANES = [1, 2, 3] as const;
const PANE_HOVER = ['hover:bg-accent/15', 'hover:bg-amber-500/15', 'hover:bg-cyan-500/15'];
const PANE_ICON = ['text-accent', 'text-amber-400', 'text-cyan-400'];

export interface TabContextMenuPosition {
  x: number;
  y: number;
}

export interface ScratchTabContextMenuProps {
  scratch: ScratchItem;
  position: TabContextMenuPosition;
  totalTabs: number;
  isFirst: boolean;
  isLast: boolean;
  /** `refocus`: an item ran or Escape was pressed — hand focus back to the row. */
  onClose: (refocus?: boolean) => void;
  onStartRename: (id: string) => void;
  onShowToast?: (message: string) => void;
  /** Moves among the scratches the host lists (default: the stored order). */
  onMove?: (direction: 'up' | 'down') => void;
  /** The pane a scratch was just opened in, for the host's pane focus. */
  onOpenedInPane?: (pane: number) => void;
  /** The control that opened the menu: a press on it toggles rather than reopens. */
  anchor?: HTMLElement | null;
  /** Where a duplicate opens (the host's focused pane). */
  targetPane?: number;
  /** Archives (or restores) the scratch; the host moves focus off a hidden row. */
  onToggleArchived?: () => void;
  /** Keeps the pad as a template; the host shows the dialog, which outlives the menu. */
  onSaveTemplate?: (pad: ScratchItem) => void;
}

export function ScratchTabContextMenu({
  scratch,
  position,
  totalTabs,
  isFirst,
  isLast,
  onClose,
  onStartRename,
  onShowToast,
  onMove,
  onOpenedInPane,
  anchor = null,
  targetPane = 0,
  onToggleArchived,
  onSaveTemplate,
}: ScratchTabContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const { canSave, needsSignIn, planUnresolved, requireAccount } = usePersonalizationAccess();
  const visitContent = useVisitScratchNote(scratch.id);
  const guest = needsSignIn && !planUnresolved;
  const temporaryNote = scratch.type === 'markdown' && !canSave && !guest;
  const duplicateLocked = temporaryNote && !planUnresolved;
  const visibleContent = temporaryNote ? visitContent : scratchWithSavedNote(scratch).content;

  // Measured once rendered, so the whole menu stays on screen wherever it opens.
  const [placed, setPlaced] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu || typeof window === 'undefined') return;
    const { width, height } = menu.getBoundingClientRect();
    setPlaced({
      left: Math.max(8, Math.min(position.x, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(position.y, window.innerHeight - height - 8)),
    });
  }, [position.x, position.y]);

  useEffect(() => {
    firstMenuItem(menuRef.current)?.focus();
  }, []);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || anchor?.contains(target)) return;
      onClose(false);
    };
    // Capture phase: the drawer (and the compact navigator) close on Escape
    // too, and an open menu takes this one.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    };
    // A menu left behind by a scroll or resize would float over the wrong row.
    const onScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      onClose(false);
    };
    const onResize = () => onClose(false);
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [onClose, anchor]);

  // Same guard as the tab's X: closing deletes the scratch for good, so a
  // written one asks first.
  const confirmClose = (targets: readonly ScratchItem[]): Promise<boolean> => {
    const written = targets.filter(
      (item) => item.content.trim() || getVisitScratchNote(item.id).trim(),
    );
    if (written.length === 0 || typeof window === 'undefined') return Promise.resolve(true);
    return requestConfirm({
      title: written.length === 1 ? 'Delete scratch?' : `Delete ${written.length} scratches?`,
      body:
        written.length === 1
          ? `Delete “${written[0]!.title}”? This cannot be undone.`
          : `Delete ${written.length} scratches? This cannot be undone.`,
      confirmLabel: written.length === 1 ? 'Delete scratch' : 'Delete scratches',
      tone: 'danger',
    });
  };

  const handleCopyContent = () => {
    if (guest && !confirmGuestScratchScope()) return;
    const text =
      scratch.type === 'markdown' ? plainTextFromNoteBlocks(visibleContent) : visibleContent;
    void copyText(text).then((ok) =>
      onShowToast?.(
        ok
          ? `Copied “${scratch.title}” content to clipboard`
          : `Could not copy “${scratch.title}” content`,
      ),
    );
    onClose(true);
  };

  const handleExport = () => {
    if (guest && !confirmGuestScratchScope()) return;
    const file = exportScratchFile(
      temporaryNote ? { ...scratch, content: visibleContent, noteFormat: 'blocks' } : scratch.id,
    );
    if (!file) return;

    if (typeof document !== 'undefined') {
      const blob = new Blob([file.content], { type: file.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.filename;
      a.click();
      // Revoking synchronously cancels the download in Firefox.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onShowToast?.(`Exported “${file.filename}”`);
    }
    onClose(true);
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Options for ${scratch.title}`}
      onKeyDown={onMenuArrowKeys}
      onBlur={(event) => {
        // Tabbing out of the menu closes it; a click outside is handled above.
        const next = event.relatedTarget as Node | null;
        if (next && !menuRef.current?.contains(next) && !anchor?.contains(next)) onClose(false);
      }}
      className="scratch-tab-context-menu fixed z-[100] w-56 overflow-y-auto rounded-xl border border-edge/80 bg-panel p-1 shadow-2xl text-xs text-ink"
      style={{
        left: `${placed?.left ?? position.x}px`,
        top: `${placed?.top ?? position.y}px`,
        maxHeight: 'calc(100vh - 16px)',
      }}
    >
      <div className="px-2.5 py-1.5 border-b border-edge/50 mb-1">
        <p className="font-semibold text-ink truncate text-xs">{scratch.title}</p>
        <p className="text-2xs text-ink3 capitalize">
          {scratch.type} {scratch.type === 'code' ? `(${scratch.codeLang})` : ''}
        </p>
      </div>

      <button
        type="button"
        role="menuitem"
        tabIndex={0}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-ink transition-colors"
        onClick={() => {
          onClose(true);
          onStartRename(scratch.id);
        }}
      >
        <PencilIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
        <span className="flex-1">Rename</span>
        <kbd className="text-2xs text-ink3 font-mono">F2</kbd>
      </button>

      {scratch.id !== DEFAULT_SCRATCH_NOTE_ID ? (
        <button
          type="button"
          role="menuitem"
          tabIndex={0}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-ink transition-colors"
          onClick={() => {
            pinScratch(scratch.id, !scratch.pinned);
            onClose(true);
          }}
        >
          {scratch.pinned ? (
            <>
              <PinOffIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span className="flex-1">Unpin</span>
            </>
          ) : (
            <>
              <PinIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
              <span className="flex-1">Pin</span>
            </>
          )}
        </button>
      ) : null}

      <button
        type="button"
        role="menuitem"
        tabIndex={0}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-ink transition-colors"
        onClick={() => {
          if (guest && !confirmGuestScratchScope()) return;
          if (temporaryNote) requireAccount();
          else if (duplicateScratch(scratch.id, { pane: targetPane })) {
            onOpenedInPane?.(targetPane);
          }
          onClose(true);
        }}
      >
        <ProLockGlyph locked={duplicateLocked}>
          <CopyIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
        </ProLockGlyph>
        <span className="flex-1">
          Duplicate
          {duplicateLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
        </span>
      </button>

      {onSaveTemplate ? (
        <button
          type="button"
          role="menuitem"
          tabIndex={0}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-ink transition-colors"
          onClick={() => {
            if (guest && !confirmGuestScratchScope()) return;
            onClose(true);
            if (temporaryNote) requireAccount();
            else onSaveTemplate({ ...scratch, content: visibleContent });
          }}
        >
          <ProLockGlyph locked={duplicateLocked}>
            <LayoutTemplateIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
          </ProLockGlyph>
          <span className="flex-1">
            Save as template
            {duplicateLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
          </span>
        </button>
      ) : null}

      <div className="my-1 border-t border-edge/50" />

      <button
        type="button"
        role="menuitem"
        tabIndex={0}
        disabled={isFirst}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-ink disabled:opacity-40 disabled:pointer-events-none transition-colors"
        onClick={() => {
          if (onMove) onMove('up');
          else moveScratch(scratch.id, 'left');
          onClose(true);
        }}
      >
        <ArrowUpIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
        <span className="flex-1">Move up</span>
        <kbd className="text-2xs text-ink3 font-mono">Alt+↑</kbd>
      </button>

      <button
        type="button"
        role="menuitem"
        tabIndex={0}
        disabled={isLast}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-ink disabled:opacity-40 disabled:pointer-events-none transition-colors"
        onClick={() => {
          if (onMove) onMove('down');
          else moveScratch(scratch.id, 'right');
          onClose(true);
        }}
      >
        <ArrowDownIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
        <span className="flex-1">Move down</span>
        <kbd className="text-2xs text-ink3 font-mono">Alt+↓</kbd>
      </button>

      <div className="my-1 border-t border-edge/50" />

      {/* Pane assignment: a scratch already in another pane trades places. */}
      {PANES.slice(0, Math.min(3, getColumnCount() + 1)).map((pane) => (
        <button
          key={pane}
          type="button"
          role="menuitem"
          tabIndex={0}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:text-ink transition-colors ${PANE_HOVER[pane - 1]}`}
          onClick={() => {
            const shown = openInPane(pane - 1, scratch.id);
            if (shown !== -1) onOpenedInPane?.(shown);
            onClose(true);
          }}
        >
          {pane === 3 ? (
            <Columns3Icon className={`h-3.5 w-3.5 ${PANE_ICON[pane - 1]}`} aria-hidden="true" />
          ) : (
            <Columns2Icon className={`h-3.5 w-3.5 ${PANE_ICON[pane - 1]}`} aria-hidden="true" />
          )}
          <span className="flex-1">
            {pane > getColumnCount() ? `Open in new pane ${pane}` : `Open in pane ${pane}`}
          </span>
        </button>
      ))}

      <div className="my-1 border-t border-edge/50" />

      {/* Export / Copy */}
      <button
        type="button"
        role="menuitem"
        tabIndex={0}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-ink transition-colors"
        onClick={handleCopyContent}
      >
        <ClipboardCopyIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
        <span>Copy content</span>
      </button>

      <button
        type="button"
        role="menuitem"
        tabIndex={0}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-ink transition-colors"
        onClick={handleExport}
      >
        <DownloadIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
        <span>Export scratch file</span>
      </button>

      {onToggleArchived && scratch.id !== DEFAULT_SCRATCH_NOTE_ID ? (
        <>
          <div className="my-1 border-t border-edge/50" />
          <button
            type="button"
            role="menuitem"
            tabIndex={0}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 hover:text-ink transition-colors"
            onClick={() => {
              onClose(false);
              onToggleArchived();
            }}
          >
            {scratch.archived ? (
              <ArchiveRestoreIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
            ) : (
              <ArchiveIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
            )}
            <span className="flex-1">{scratch.archived ? 'Restore' : 'Archive'}</span>
          </button>
        </>
      ) : null}

      <div className="my-1 border-t border-edge/50" />

      {/* Deleting: a scratch is gone for good, so a written one asks first. */}
      <button
        type="button"
        role="menuitem"
        tabIndex={0}
        disabled={totalTabs <= 1 || scratch.id === DEFAULT_SCRATCH_NOTE_ID}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-ink hover:bg-red-500/15 hover:text-red-300 disabled:opacity-40 disabled:pointer-events-none transition-colors"
        onClick={() => {
          const target = scratch;
          onClose(true);
          void confirmClose([target]).then((ok) => {
            if (ok) deleteScratch(target.id);
          });
        }}
      >
        <XIcon className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
        <span>Delete scratch</span>
      </button>

      <button
        type="button"
        role="menuitem"
        tabIndex={0}
        disabled={totalTabs <= 1}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-ink hover:bg-accent/15 disabled:opacity-40 disabled:pointer-events-none transition-colors"
        onClick={() => {
          const id = scratch.id;
          const others = getMultiScratches().filter(
            (item) =>
              item.id !== id &&
              item.id !== DEFAULT_SCRATCH_NOTE_ID &&
              !item.pinned &&
              !item.archived,
          );
          onClose(true);
          void confirmClose(others).then((ok) => {
            if (ok) closeOtherScratches(id);
          });
        }}
      >
        <XSquareIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
        <span>Delete other scratches</span>
      </button>
    </div>
  );
}
