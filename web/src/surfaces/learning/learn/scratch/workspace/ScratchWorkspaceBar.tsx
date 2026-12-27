import { dayKey } from '@/store/persistence/activity';
import { chordHint } from '@/lib/utils/keyboard';
import { countLabel } from '@/lib/utils/plural';
import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  Columns2Icon,
  Columns3Icon,
  CopyIcon,
  DownloadIcon,
  Maximize2Icon,
  Minimize2Icon,
  MoreHorizontalIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PinIcon,
  PinOffIcon,
  RotateCcwIcon,
  SparklesIcon,
  SquareIcon,
  UploadIcon,
} from 'lucide-react';
import {
  confirmGuestScratchScope,
  duplicateScratch,
  exportAllScratchesJson,
  importScratchesFromJson,
  pinScratch,
  resetColumnWidths,
  setColumnCount,
  toggleStudioFocus,
  useColumnCount,
  useMultiScratchColumnIds,
  useMultiScratches,
  useStudioFocus,
} from '@/store/persistence/multiScratchStore';
import { cn } from '@/lib/utils/cn';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import {
  PRO_LOCK_HOST,
  PRO_LOCK_SR_SUFFIX,
  ProLockBadge,
  ProLockGlyph,
} from '@linearbits/design/components/ProLockBadge';
import { DEFAULT_SCRATCH_NOTE_ID } from '../scratchNote';
import {
  SCRATCH_TYPE_LABEL,
  ScratchTabIcon,
  resolveScratchTab,
  scratchTabTitle,
} from './scratchTabs';
import { useScratchActions, useScratchFocusedPane } from './scratchWorkspaceContext';
import { firstMenuItem, onMenuArrowKeys } from './menuKeys';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

const LAYOUTS = [
  { count: 1, label: 'Single pane', icon: SquareIcon },
  { count: 2, label: 'Two panes', icon: Columns2Icon },
  { count: 3, label: 'Three panes', icon: Columns3Icon },
] as const;

function BackupMenu({ onClose, anchor }: { onClose: () => void; anchor: HTMLElement | null }) {
  const { showToast, openImport } = useScratchActions();
  const { canSave, needsSignIn, planUnresolved, requireAccount } = usePersonalizationAccess();
  const guest = needsSignIn && !planUnresolved;
  const canExport = canSave;
  const backupLocked = !canExport && !planUnresolved;
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [position, setPosition] = useState<{ right: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const viewportWidth = typeof window === 'undefined' ? 1024 : window.innerWidth;
    setPosition({ right: Math.max(8, viewportWidth - rect.right), top: rect.bottom + 6 });
  }, [anchor]);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || anchor?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
      anchor?.focus();
    };
    const onScroll = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onClose);
    };
  }, [anchor, onClose]);

  // Every item closes the menu; the keyboard goes back to the button that opened it.
  const done = () => {
    onClose();
    anchor?.focus();
  };

  // Once placed: the menu is invisible until then, and an invisible item takes no focus.
  useEffect(() => {
    if (position) firstMenuItem(menuRef.current)?.focus();
  }, [position]);

  const exportBackup = () => {
    done();
    if (guest && !confirmGuestScratchScope()) return;
    if (!canExport) {
      requireAccount();
      return;
    }
    const json = exportAllScratchesJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `linearbits-scratches-backup-${dayKey(new Date())}.json`;
    link.click();
    // Revoking synchronously cancels the download in Firefox.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported scratchpad backup');
  };

  const importBackup = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    done();
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('File size exceeds 10MB limit');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => showToast('Failed to read file');
    reader.onload = (loaded) => {
      const content = loaded.target?.result;
      if (typeof content !== 'string' || (guest && !confirmGuestScratchScope())) return;
      const result = importScratchesFromJson(content);
      if (result.importedCount > 0) {
        showToast(`Imported ${countLabel(result.importedCount, 'scratch', 'scratches')}`);
      } else if (result.errors.length > 0) {
        showToast(`Import failed: ${result.errors[0]}`);
      } else {
        showToast('No scratches found in that backup');
      }
    };
    reader.readAsText(file);
  };

  const itemClass =
    'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-ink hover:bg-accent/15 focus-visible:bg-accent/15 focus-visible:outline-none';

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Scratch workspace options"
      onKeyDown={onMenuArrowKeys}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && !menuRef.current?.contains(next) && !anchor?.contains(next)) onClose();
      }}
      className="fixed z-[100] w-60 rounded-xl border border-edge bg-panel p-1 shadow-2xl"
      style={{
        right: position?.right ?? 0,
        top: position?.top ?? 0,
        visibility: position ? 'visible' : 'hidden',
      }}
    >
      <button
        tabIndex={0}
        type="button"
        role="menuitem"
        className={itemClass}
        onClick={() => {
          // Focus goes back first, so the import dialog returns it there.
          done();
          openImport();
        }}
      >
        <SparklesIcon aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
        <span className="flex-1">Import code</span>
        <kbd className="font-mono text-2xs text-ink3">{chordHint('⌘I')}</kbd>
      </button>
      <div className="my-1 border-t border-edge/50" />
      <button
        tabIndex={0}
        type="button"
        role="menuitem"
        aria-label={`Export all scratches as backup JSON${backupLocked ? PRO_LOCK_SR_SUFFIX : ''}`}
        className={itemClass}
        onClick={exportBackup}
      >
        <ProLockGlyph locked={backupLocked}>
          <DownloadIcon aria-hidden="true" className="h-3.5 w-3.5 text-ink3" />
        </ProLockGlyph>
        <span className="flex-1">Export backup</span>
      </button>
      <button
        tabIndex={0}
        type="button"
        role="menuitem"
        aria-label="Import scratches from backup JSON"
        className={itemClass}
        onClick={() => fileInputRef.current?.click()}
      >
        <UploadIcon aria-hidden="true" className="h-3.5 w-3.5 text-ink3" />
        <span className="flex-1">Restore from backup</span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="Upload scratches backup JSON"
        className="hidden"
        onChange={importBackup}
      />
    </div>
  );
}

/**
 * The strip above the panes: the navigator toggle, where the focused pane is,
 * the pane layout, and actions on the focused scratch.
 */
export function ScratchWorkspaceBar({
  navId,
  navOpen,
  compact,
  onToggleNav,
}: {
  navId: string;
  navOpen: boolean;
  /** The navigator slides over the panes: the title doubles as its switch. */
  compact: boolean;
  onToggleNav: () => void;
}) {
  const { variant, setFocusedPane } = useScratchActions();
  const focusedPane = useScratchFocusedPane();
  const { canSave, needsSignIn, planUnresolved, requireAccount } = usePersonalizationAccess();
  const scratches = useMultiScratches();
  const columnIds = useMultiScratchColumnIds();
  const columnCount = useColumnCount();
  const studioFocus = useStudioFocus();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement | null>(null);

  const pane = Math.min(focusedPane, columnIds.length - 1);
  const tab = resolveScratchTab(columnIds[pane] ?? '', scratches);
  const pad = tab?.kind === 'pad' ? tab.scratch : null;
  const guest = needsSignIn && !planUnresolved;
  const canDuplicateNote = canSave;
  const duplicateLocked = pad?.type === 'markdown' && !canDuplicateNote && !planUnresolved;

  return (
    <div className="scratch-ws__bar" {...tourAnchor(TOUR_ANCHORS.scratchBar)}>
      <button
        tabIndex={0}
        type="button"
        className="scratch-ws__bar-btn"
        aria-label={navOpen ? 'Hide navigator' : 'Show navigator'}
        aria-expanded={navOpen}
        aria-controls={navId}
        title={navOpen ? 'Hide navigator' : 'Show navigator'}
        onClick={onToggleNav}
      >
        {navOpen ? (
          <PanelLeftCloseIcon aria-hidden="true" />
        ) : (
          <PanelLeftOpenIcon aria-hidden="true" />
        )}
      </button>

      {tab && compact ? (
        <button
          tabIndex={0}
          type="button"
          className="scratch-ws__crumb scratch-ws__crumb--switch"
          aria-label={`${scratchTabTitle(tab)} — switch to another tab`}
          aria-expanded={navOpen}
          aria-controls={navId}
          onClick={onToggleNav}
        >
          <ScratchTabIcon tab={tab} />
          <span className="scratch-ws__crumb-title">{scratchTabTitle(tab)}</span>
          {columnCount > 1 ? (
            <span className={`scratch-ws__crumb-pane scratch-nav__pane--${pane + 1}`}>
              {pane + 1}
            </span>
          ) : null}
          <ChevronDownIcon aria-hidden="true" className="scratch-ws__crumb-sep" />
        </button>
      ) : tab ? (
        <p className="scratch-ws__crumb">
          <span className="scratch-ws__crumb-group">
            {tab.kind === 'view' ? 'Library' : SCRATCH_TYPE_LABEL[tab.scratch.type]}
          </span>
          <ChevronRightIcon aria-hidden="true" className="scratch-ws__crumb-sep" />
          <ScratchTabIcon tab={tab} />
          <span className="scratch-ws__crumb-title">{scratchTabTitle(tab)}</span>
          {columnCount > 1 ? (
            <span className={`scratch-ws__crumb-pane scratch-nav__pane--${pane + 1}`}>
              Pane {pane + 1}
            </span>
          ) : null}
        </p>
      ) : (
        <span className="flex-1" />
      )}

      <div className="scratch-ws__bar-tools">
        {pad ? (
          <span className="scratch-ws__bar-group">
            {pad.id !== DEFAULT_SCRATCH_NOTE_ID ? (
              <button
                tabIndex={0}
                type="button"
                className="scratch-ws__bar-btn"
                title={pad.pinned ? 'Unpin scratch' : 'Pin scratch'}
                aria-label={pad.pinned ? 'Unpin scratch' : 'Pin scratch'}
                aria-pressed={pad.pinned}
                onClick={() => pinScratch(pad.id, !pad.pinned)}
              >
                {pad.pinned ? (
                  <PinOffIcon aria-hidden="true" className="text-accent" />
                ) : (
                  <PinIcon aria-hidden="true" />
                )}
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              className={cn('scratch-ws__bar-btn', duplicateLocked && PRO_LOCK_HOST)}
              title="Duplicate scratch"
              aria-label={`Duplicate scratch${duplicateLocked ? PRO_LOCK_SR_SUFFIX : ''}`}
              onClick={() => {
                if (guest && !confirmGuestScratchScope()) return;
                if (pad.type === 'markdown' && !canDuplicateNote) requireAccount();
                else if (duplicateScratch(pad.id, { pane })) setFocusedPane(pane);
              }}
            >
              <CopyIcon aria-hidden="true" />
              {duplicateLocked ? <ProLockBadge /> : null}
            </button>
          </span>
        ) : null}

        <span
          className="scratch-ws__layout scratch-ws__bar-btn--wide-only"
          role="group"
          aria-label="Pane layout"
        >
          {LAYOUTS.map(({ count, label, icon: Icon }) => (
            <button
              tabIndex={0}
              key={count}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={columnCount === count}
              onClick={() => setColumnCount(count)}
            >
              <Icon aria-hidden="true" />
            </button>
          ))}
        </span>
        {columnCount > 1 ? (
          <button
            tabIndex={0}
            type="button"
            className="scratch-ws__bar-btn scratch-ws__bar-btn--wide-only"
            title="Equalize pane widths"
            aria-label="Equalize pane widths"
            onClick={resetColumnWidths}
          >
            <RotateCcwIcon aria-hidden="true" />
          </button>
        ) : null}

        {variant === 'page' ? (
          <button
            tabIndex={0}
            type="button"
            className="scratch-ws__bar-btn"
            title={studioFocus ? 'Exit focus mode' : 'Focus mode: hide the page header'}
            aria-label={studioFocus ? 'Exit focus mode' : 'Focus mode'}
            aria-pressed={studioFocus}
            onClick={toggleStudioFocus}
          >
            {studioFocus ? (
              <Minimize2Icon aria-hidden="true" />
            ) : (
              <Maximize2Icon aria-hidden="true" />
            )}
          </button>
        ) : null}

        <button
          ref={moreRef}
          type="button"
          className="scratch-ws__bar-btn"
          aria-label="More scratch options"
          aria-haspopup="menu"
          aria-expanded={moreOpen}
          title="Import code, backups"
          tabIndex={0}
          {...tourAnchor(TOUR_ANCHORS.scratchMore)}
          onClick={() => setMoreOpen((prev) => !prev)}
        >
          <MoreHorizontalIcon aria-hidden="true" />
        </button>
        {moreOpen ? (
          <BackupMenu anchor={moreRef.current} onClose={() => setMoreOpen(false)} />
        ) : null}
      </div>
    </div>
  );
}
