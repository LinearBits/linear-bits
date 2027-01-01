import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { KeyboardIcon, SearchIcon, XIcon } from 'lucide-react';
import { KeyboardShortcut, ShadowScrollArea } from '@linearbits/design/ui/ChromePolish';
import { cn } from '@/lib/utils/cn';
import { canAccessExtension } from '@/lib/extensions/access';
import {
  getExtensionModuleAccess,
  getExtensionShortcuts,
  isExtensionEnabled,
} from '@/lib/extensions/contributions';
import { useExtensionViewerAccess } from '@/hooks/useExtensionViewerAccess';
import { keyCapLabel } from '@/lib/utils/keyboard';
import { useBackdropDismiss } from '@/lib/utils/useBackdropDismiss';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { openGlobalSearch } from '@/lib/search/searchEvents';
import { chromeText } from '../chromeUi';

export interface ShortcutEntry {
  keys: string[];
  label: string;
}

export const WORKSPACE_SHORTCUTS: ShortcutEntry[] = [
  { keys: ['←', '→'], label: 'Step back / forward' },
  { keys: ['Space'], label: 'Play / pause' },
  { keys: ['Home', 'End'], label: 'Jump to first / last frame' },
  { keys: ['C'], label: 'Focus canvas (collapse chrome)' },
  { keys: ['F'], label: 'Presentation mode' },
  { keys: ['?'], label: 'Toggle this help' },
  { keys: ['⌘', 'K'], label: 'Command palette' },
  { keys: ['Shift', 'drag'], label: 'Box-select panels' },
  { keys: ['Delete'], label: 'Remove selected panels' },
  { keys: ['Esc'], label: 'Close overlay / exit presentation' },
];

export const LEARNING_STUDIO_SHORTCUTS: ShortcutEntry[] = [
  { keys: ['←', '→'], label: 'Previous / next problem' },
  { keys: ['↑', '↓'], label: 'Previous / next stage (Understand · Run)' },
  { keys: ['[', ']'], label: 'Previous / next problem (alt)' },
  { keys: ['\\'], label: 'Collapse problem column' },
  { keys: ['C'], label: 'Focus canvas (collapse chrome)' },
  { keys: ['F'], label: 'Presentation mode' },
];

const RECALL_SHORTCUTS: ShortcutEntry[] = [
  { keys: ['⌘', '\\'], label: 'Toggle blind recall' },
  { keys: ['⌘', '⇧', 'R'], label: 'Clear attempt' },
  { keys: ['⌘', '.'], label: 'Toggle line / diff pointer' },
  { keys: ['⌘', '⇧', '.'], label: 'Cycle reveal ahead (full/dim/blur/hidden)' },
  { keys: ['⌘', '⇧', '−'], label: 'Decrease editor font size' },
  { keys: ['⌘', '⇧', '+'], label: 'Increase editor font size' },
];

export const INTERVIEW_SHORTCUTS: ShortcutEntry[] = [
  { keys: ['Space'], label: 'Pause / resume stage timer' },
  { keys: ['+'], label: 'Extend stage timer (+5 min)' },
  { keys: ['−'], label: 'Shorten stage timer (-1 min)' },
];

// Open state lives in its own module so cold-boot chrome can open the overlay
// without pulling this UI chunk into the initial bundle.
export { closeShortcutsHelp, openShortcutsHelp, setShortcutsHelpOpen } from './shortcutsHelpStore';
import { closeShortcutsHelp, useShortcutsHelpOpen } from './shortcutsHelpStore';

/**
 * App-wide mount for the shortcuts overlay (parity with GlobalSearchHost).
 * Lazy-mounts the dialog on first open so cold routes stay cheap.
 */
export function ShortcutsHelpHost() {
  const open = useShortcutsHelpOpen();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);
  if (!mounted) return null;
  return open ? <ShortcutsOverlay onClose={closeShortcutsHelp} /> : null;
}

function matchesShortcutQuery(shortcut: ShortcutEntry, query: string): boolean {
  if (!query) return true;
  if (shortcut.label.toLowerCase().includes(query)) return true;
  return shortcut.keys.some((k) => {
    const lower = k.toLowerCase();
    if (lower.includes(query)) return true;
    if (
      k === '⌘' &&
      ('cmd'.includes(query) || 'ctrl'.includes(query) || 'command'.includes(query))
    ) {
      return true;
    }
    if (k === '⇧' && 'shift'.includes(query)) return true;
    return false;
  });
}

export function ShortcutsOverlay({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const filterInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState('');
  const extensionAccess = useExtensionViewerAccess();
  const backdrop = useBackdropDismiss<HTMLDivElement>(onClose);
  useFocusTrap(true, panelRef, {
    onEscape: onClose,
    initialFocusSelector: 'button[aria-label="Close keyboard shortcuts"]',
  });

  const isApple =
    typeof navigator === 'undefined' ||
    /Mac|iPhone|iPad|iPod/i.test(`${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`);

  const extensionShortcuts = useMemo<ShortcutEntry[]>(() => {
    return getExtensionShortcuts().flatMap((entry) => {
      if (!isExtensionEnabled(entry.owner, entry.shortcut.featureFlag, extensionAccess)) return [];
      if (
        !canAccessExtension(
          [getExtensionModuleAccess(entry.owner), entry.shortcut.access],
          extensionAccess.viewer,
        )
      ) {
        return [];
      }
      const keys = entry.shortcut.keys.split('+').map((part) => {
        const clean = part.trim();
        const lower = clean.toLowerCase();
        if (lower === 'mod') return isApple ? '⌘' : 'Ctrl';
        if (lower === 'meta') return '⌘';
        if (lower === 'shift') return isApple ? '⇧' : 'Shift';
        if (lower === 'alt') return isApple ? '⌥' : 'Alt';
        return clean.length === 1 ? clean.toUpperCase() : clean;
      });
      return [{ keys, label: entry.shortcut.description }];
    });
  }, [extensionAccess, isApple]);

  const normalizedQuery = filter.trim().toLowerCase();
  const sections = useMemo(
    () =>
      [
        { title: 'Workspace', shortcuts: WORKSPACE_SHORTCUTS },
        { title: 'Studio', shortcuts: LEARNING_STUDIO_SHORTCUTS },
        { title: 'Recall editor', shortcuts: RECALL_SHORTCUTS },
        { title: 'Interview', shortcuts: INTERVIEW_SHORTCUTS },
        ...(extensionShortcuts.length
          ? [{ title: 'Extensions', shortcuts: extensionShortcuts }]
          : []),
      ]
        .map((section) => ({
          ...section,
          shortcuts: section.shortcuts.filter((s) => matchesShortcutQuery(s, normalizedQuery)),
        }))
        .filter((section) => section.shortcuts.length > 0),
    [extensionShortcuts, normalizedQuery],
  );

  return (
    <div
      className="shortcuts-overlay fixed inset-0 z-[var(--z-modal,100)] grid place-items-center bg-bg/70 p-4 backdrop-blur-md"
      {...backdrop}
      onKeyDown={(e) => {
        if (e.key === '?' && document.activeElement !== filterInputRef.current) {
          e.preventDefault();
          onClose();
        }
      }}
      role="dialog"
      aria-labelledby={titleId}
      aria-modal="true"
    >
      <div
        ref={panelRef}
        className="shortcuts-overlay__card max-h-[min(82vh,44rem)] w-[420px] max-w-[92vw] overflow-hidden rounded-lg border border-edge bg-panel shadow-theme-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shortcuts-overlay__header flex items-center justify-between border-b border-edge bg-panel px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-[var(--radius)] border border-edge bg-surface-75 text-ink2">
              <KeyboardIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 id={titleId} className={cn('font-semibold text-ink', chromeText.base)}>
                Keyboard shortcuts
              </h2>
              <p className={cn('truncate text-ink3', chromeText.xs)}>
                Move faster through the workspace.
              </p>
            </div>
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={onClose}
            className="shortcuts-overlay__close grid h-7 w-7 place-items-center rounded-[var(--radius)] text-ink3 transition-colors hover:bg-panel2 hover:text-ink"
            aria-label="Close keyboard shortcuts"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="border-b border-edge bg-surface-75 px-3 py-2">
          <div className="flex items-center gap-2 rounded-[var(--studio-control,6px)] border border-edge bg-panel px-2.5 py-1.5 focus-within:border-accent">
            <SearchIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />
            <input
              ref={filterInputRef}
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter shortcuts…"
              aria-label="Filter shortcuts"
              className={cn(
                'w-full min-w-0 bg-transparent text-ink outline-none placeholder:text-ink3',
                chromeText.sm,
              )}
            />
            {filter ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  setFilter('');
                  filterInputRef.current?.focus();
                }}
                aria-label="Clear shortcut filter"
                className="grid h-5 w-5 shrink-0 place-items-center rounded text-ink3 hover:bg-panel2 hover:text-ink"
              >
                <XIcon className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
        <ShadowScrollArea
          className="max-h-[calc(min(82vh,44rem)-10.5rem)]"
          viewportClassName="ws-scroll p-3"
        >
          {sections.length === 0 ? (
            <p role="status" className={cn('py-6 text-center text-ink3', chromeText.sm)}>
              No shortcuts match &ldquo;{filter.trim()}&rdquo;.
            </p>
          ) : (
            sections.map((section, idx) => (
              <div key={section.title}>
                {idx > 0 ? (
                  <div className="shortcuts-overlay__divider my-3 border-t border-edge" />
                ) : null}
                <ShortcutSection title={section.title} shortcuts={section.shortcuts} />
              </div>
            ))
          )}
        </ShadowScrollArea>
        <div className="flex items-center justify-between border-t border-edge bg-surface-75 px-3.5 py-2">
          <span className={cn('text-ink3', chromeText['2xs'])}>Press ? or Esc to close</span>
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              onClose();
              openGlobalSearch();
            }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[var(--studio-control,6px)] border border-edge bg-panel px-2 py-1 font-medium text-ink2 transition hover:border-border-control hover:text-ink',
              chromeText.xs,
            )}
          >
            <span>Command palette</span>
            <KeyboardShortcut keys={['Meta', 'K']} variant="pill" />
          </button>
        </div>
      </div>
    </div>
  );
}

function ShortcutSection({ title, shortcuts }: { title: string; shortcuts: ShortcutEntry[] }) {
  return (
    <section aria-label={title}>
      <p className="mb-1.5 font-mono text-2xs font-medium uppercase tracking-[0.08em] text-ink3">
        {title}
      </p>
      <div className="shortcuts-overlay__list flex flex-col gap-0.5">
        {shortcuts.map((shortcut) => (
          <div
            key={shortcut.label}
            className="shortcuts-overlay__row flex items-center justify-between gap-3 rounded-[var(--studio-control,6px)] px-2 py-1.5 transition-colors hover:bg-panel2/70"
          >
            <span className={cn(chromeText.tight, 'text-ink2')}>{shortcut.label}</span>
            <span className="shortcuts-overlay__keys flex shrink-0 gap-0.5">
              {shortcut.keys.map((key) => (
                <kbd
                  key={key}
                  className={cn(
                    'shortcuts-overlay__kbd rounded-[4px] border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-ink',
                    chromeText.xs,
                  )}
                >
                  {keyCapLabel(key)}
                </kbd>
              ))}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
