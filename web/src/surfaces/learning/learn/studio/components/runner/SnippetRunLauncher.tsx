/**
 * "Edit & Run" for any code snippet — sits bottom-right over the code surface
 * and opens the snippet's own scratch in Quick Scratch, where it runs through
 * the lesson run session. There is no runner dialog: the drawer owns Escape,
 * focus return, and the page's scroll.
 */
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { ChevronDownIcon, Code2Icon, ExternalLinkIcon } from 'lucide-react';
import type { LessonCodeRun } from '@/content/lessons/types';
import { useCatalogItem } from '@/content/catalogStore';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { runnerSnippetSupported } from '@/lib/run/runnerSnippetSupport';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { cn } from '@/lib/utils/cn';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { openQuickScratch } from '@/store/learn/quickScratchStore';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { warmRunStage } from '@/surfaces/learning/learn/studio/studioStageNav';
import { snippetScratchRequest } from './snippetScratch';

export interface SnippetRunLauncherProps {
  code: string;
  lang: string;
  /**
   * Persistence + runner-certification key. Embedding surfaces prefix it
   * (`ref-`, `aside-`, `copy-`, `overview-`, `mobile-read-`, `lesson-…-n`, and
   * the pattern panel's `pattern-<lesson id>`, which can coincide with a real
   * Algorithm Patterns reading id), so it is NOT a reliable catalog item id and
   * must never be the thing the practice gate asks about.
   */
  itemId: string;
  /**
   * Catalog item this snippet's code belongs to — what the practice gate keys
   * on. Without it the gate asks about `itemId` only when the catalog knows that
   * id as a real item.
   */
  gateItemId?: string;
  run?: LessonCodeRun;
  /** Opens the active problem's full Run workspace. Omit when no canonical problem target exists. */
  onOpenRunPage?: () => void;
  className?: string;
}

const EMPTY_RUN: LessonCodeRun = {};
const MENU_ITEM_SELECTOR = '[role="menuitem"]:not([aria-disabled="true"])';
const MENU_ITEM_CLASS =
  'flex w-full items-center gap-2 rounded-md border-0 bg-transparent px-2.5 py-2 text-left text-xs text-ink transition-colors hover:bg-accentbg focus-visible:bg-accentbg focus-visible:outline-none';

export function SnippetRunLauncher({
  code,
  lang,
  itemId,
  gateItemId,
  run: runConfig = EMPTY_RUN,
  onOpenRunPage,
  className,
}: SnippetRunLauncherProps) {
  const runtime = useAppRuntime();
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuFocusEdgeRef = useRef<'first' | 'last'>('first');
  const isMobile = useIsMobile();
  const [menuOpen, setMenuOpen] = useState(false);
  // Uncertified fragments (including unmarked Go snippets that need stdin or
  // have no entrypoint) stay unsupported — the label becomes "Open Run
  // workspace" when a canonical problem exists, never a fake local runner.
  const supportQuery = useMemo(
    () =>
      accountQuery<boolean>(
        ['learning', 'snippet-run-supported', itemId, lang, code],
        () => runnerSnippetSupported({ itemId, code, language: lang }).catch(() => false),
        { staleTime: Infinity },
      ),
    [code, itemId, lang],
  );
  const supportResult = useAccountQuery(supportQuery);
  const snippetSupported = supportResult.data === true;
  // Edit & Run happens in Quick Scratch; with it off a certified snippet falls
  // back to the Run page like an uncertified one.
  const scratchEnabled = useFeatureFlag('scratch');
  const supported = snippetSupported && scratchEnabled;

  /**
   * The lesson reading surface is deliberately ungated, and this is the one
   * control on it that executes code — so it asks about the problem it would
   * run rather than about the page it happens to sit on.
   *
   * `gateItemId`, not `itemId`: `itemId` is a persistence/certification key
   * that embedding surfaces prefix, and an id the catalog cannot resolve
   * verdicts OPEN — which would hand a locked viewer a working runner.
   */
  const explicitGate = gateItemId?.trim() || null;
  const fallbackItem = useCatalogItem(explicitGate ? '' : itemId);
  const gateTarget = explicitGate ?? (fallbackItem ? itemId : null);
  const gateItem = useCatalogItem(gateTarget ?? '');
  const practiceAccess = useCatalogItemAccess(gateTarget ?? '');
  const gateOpen = !gateTarget || practiceAccess.state === 'open';
  // Resolved to locked only — 'resolving' must not flash a lock at a subscriber.
  const locked = Boolean(gateTarget) && practiceAccess.state === 'locked';
  const lockedReason = practiceAccess.state === 'locked' ? practiceAccess.reason : 'plan';
  const { promptLockedAccess } = useLockedAccessPrompt();
  const promptProblemLock = useCallback(() => {
    promptLockedAccess({
      reason: lockedReason,
      feature: 'this problem',
      source: 'locked-snippet-run',
    });
  }, [lockedReason, promptLockedAccess]);

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeMenuAndRefocus = useCallback(() => {
    setMenuOpen(false);
    triggerRef.current?.focus();
  }, []);
  const { panelRef: menuRef, panelStyle: menuStyle } = useAnchoredPopover({
    open: menuOpen,
    onClose: closeMenu,
    anchorRef: triggerRef,
    align: 'right',
    placement: 'above',
    panelWidth: 232,
    gap: 6,
  });

  useEffect(() => {
    setMenuOpen(false);
  }, [supported, isMobile, code, itemId, lang]);

  const openScratch = useCallback(() => {
    openQuickScratch(
      {
        snippet: snippetScratchRequest({
          code,
          lang,
          itemId,
          gateItemId: gateTarget,
          gateItemTitle: gateItem?.title,
          run: runConfig,
          onProblem: Boolean(onOpenRunPage),
        }),
      },
      runtime,
    );
  }, [code, gateItem?.title, gateTarget, itemId, lang, onOpenRunPage, runConfig, runtime]);

  const onTriggerClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      // A locked problem asks first: neither the pad nor the Run page would run it.
      if (locked) {
        promptProblemLock();
        return;
      }
      if (!supported) {
        onOpenRunPage?.();
        return;
      }
      // Phones get one compact control; the scratch's own chips lead to the Run page.
      if (!onOpenRunPage || isMobile) {
        openScratch();
        return;
      }
      setMenuOpen((open) => !open);
    },
    [isMobile, locked, onOpenRunPage, openScratch, promptProblemLock, supported],
  );

  useEffect(() => {
    if (!menuOpen) return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR) ?? [],
    );
    const target = menuFocusEdgeRef.current === 'last' ? items[items.length - 1] : items[0];
    target?.focus();
    menuFocusEdgeRef.current = 'first';
  }, [menuOpen, menuRef]);

  const onTriggerKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (
        !supported ||
        !onOpenRunPage ||
        isMobile ||
        (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      menuFocusEdgeRef.current = event.key === 'ArrowUp' ? 'last' : 'first';
      setMenuOpen(true);
    },
    [isMobile, onOpenRunPage, supported],
  );

  const onMenuKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenuAndRefocus();
        return;
      }
      if (event.key === 'Tab') {
        closeMenu();
        return;
      }
      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR) ?? [],
      );
      if (!items.length) return;
      const current = items.indexOf(document.activeElement as HTMLElement);
      const focusAt = (index: number) => {
        event.preventDefault();
        event.stopPropagation();
        items[(index + items.length) % items.length]?.focus();
      };
      if (event.key === 'ArrowDown') focusAt(current + 1);
      else if (event.key === 'ArrowUp') focusAt(current - 1);
      else if (event.key === 'Home') focusAt(0);
      else if (event.key === 'End') focusAt(items.length - 1);
    },
    [closeMenu, closeMenuAndRefocus, menuRef],
  );

  const openScratchFromMenu = useCallback(() => {
    closeMenuAndRefocus();
    openScratch();
  }, [closeMenuAndRefocus, openScratch]);

  const openRunPageFromMenu = useCallback(() => {
    closeMenuAndRefocus();
    onOpenRunPage?.();
  }, [closeMenuAndRefocus, onOpenRunPage]);

  // Phones: the floating button never fit, so a certified snippet whose gate is
  // open gets a compact control instead; an uncertified one still only offers
  // the Run page.
  const visible = isMobile
    ? (supported && gateOpen) || (!supported && Boolean(onOpenRunPage))
    : supported || Boolean(onOpenRunPage);
  const withMenu = supported && Boolean(onOpenRunPage) && !isMobile;
  // The trigger wears the lock when its own click would be refused: a locked
  // problem, or a scratch-only trigger while scratch pads are plan-held.
  const triggerLocked = locked;

  return (
    <>
      {visible ? (
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          className={cn(
            'snippet-run-float nodrag nowheel nopan',
            'pointer-events-auto absolute bottom-2 right-2 z-20',
            'inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5',
            'border text-[0.7rem] font-semibold leading-none shadow-md backdrop-blur-sm',
            'border-accent/50 bg-accent text-[var(--accent-contrast)] hover:-translate-y-px hover:brightness-105',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
            isMobile && 'snippet-run-float--compact h-6 px-2',
            className,
          )}
          onPointerEnter={onOpenRunPage ? () => warmRunStage(runtime) : undefined}
          onFocus={onOpenRunPage ? () => warmRunStage(runtime) : undefined}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
          onClick={onTriggerClick}
          onKeyDown={onTriggerKeyDown}
          aria-label={
            supported
              ? isMobile
                ? `Edit and run this snippet in Scratch${triggerLocked ? PRO_LOCK_SR_SUFFIX : ''}`
                : undefined
              : `Open Run workspace${triggerLocked ? PRO_LOCK_SR_SUFFIX : ''}`
          }
          aria-expanded={withMenu ? menuOpen : undefined}
          aria-haspopup={withMenu ? 'menu' : supported ? 'dialog' : undefined}
          aria-controls={withMenu && menuOpen ? menuId : undefined}
        >
          <ProLockGlyph locked={triggerLocked}>
            {supported ? (
              <Code2Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            ) : (
              <ExternalLinkIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            )}
          </ProLockGlyph>
          {supported
            ? isMobile
              ? 'Run'
              : 'Edit & Run'
            : isMobile
              ? 'Run page'
              : 'Open Run workspace'}
          {triggerLocked && supported && !isMobile ? (
            <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span>
          ) : null}
          {withMenu ? (
            <ChevronDownIcon
              className={cn('h-3 w-3 shrink-0 transition-transform', menuOpen && 'rotate-180')}
              aria-hidden
            />
          ) : null}
        </button>
      ) : null}

      {withMenu && menuOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label="Edit & Run actions"
              className="snippet-run-menu fixed z-[200] flex flex-col gap-0.5 overflow-y-auto rounded-lg border border-edge bg-panel p-1 shadow-[var(--shadow-xl)]"
              style={menuStyle}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={onMenuKeyDown}
            >
              <button
                tabIndex={0}
                type="button"
                role="menuitem"
                className={MENU_ITEM_CLASS}
                onClick={openScratchFromMenu}
              >
                <Code2Icon className="h-4 w-4 shrink-0 text-accent" aria-hidden />
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">Edit &amp; run in Scratch</span>
                  <span className="text-[0.65rem] leading-tight text-ink3">
                    Open this snippet in Quick Scratch
                  </span>
                </span>
              </button>
              <button
                tabIndex={0}
                type="button"
                role="menuitem"
                className={MENU_ITEM_CLASS}
                onClick={openRunPageFromMenu}
              >
                <ExternalLinkIcon className="h-4 w-4 shrink-0 text-accent" aria-hidden />
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">Open Run workspace</span>
                  <span className="text-[0.65rem] leading-tight text-ink3">
                    Use the full problem runner
                  </span>
                </span>
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
