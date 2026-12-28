import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRightIcon,
  BookOpenIcon,
  ChevronDownIcon,
  FilmIcon,
  NotebookTabsIcon,
  SparklesIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { pagePath } from '@/lib/navigation/appRoute';
import { cn } from '@/lib/utils/cn';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useFeaturePlanPrompt } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { setPendingCanvasAddition } from '@/store/canvas/pendingProblemDrop';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { problemStudyCanvasPath } from '@/lib/navigation/problemCanvasUrl';
import './problemCanvasMenu.css';

export interface ProblemCanvasMenuProps {
  itemId: string;
  itemTitle?: string;
  className?: string;
}

type SendKind = 'problem' | 'bundle' | 'scene' | 'animation';

const SEND_OPTIONS: { kind: SendKind; icon: LucideIcon; title: string; hint: string }[] = [
  { kind: 'problem', icon: BookOpenIcon, title: 'Problem card', hint: 'Brief, cases and notes' },
  {
    kind: 'bundle',
    icon: ZapIcon,
    title: '1-click topic bundle',
    hint: 'Problem, scene and replay together',
  },
  { kind: 'scene', icon: SparklesIcon, title: 'Memory scene', hint: 'The 3D palace room card' },
  { kind: 'animation', icon: FilmIcon, title: 'Algorithm animation', hint: 'Step player card' },
];

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const NEW_TAB_KEYS = IS_MAC ? '⌘-click' : 'Ctrl-click';

function menuItems(menu: HTMLElement | null): HTMLElement[] {
  return menu ? Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]')) : [];
}

function opensElsewhere(event: MouseEvent) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

/**
 * The problem's study canvas as one split control on the desk crumb row: the
 * face opens the learner's own canvas (a modified click opens it in a new tab),
 * the chevron opens a menu that also sends the problem, its bundle, scene, or
 * replay to the shared board. Both sit behind the `canvas` plan wall.
 */
export function ProblemCanvasMenu({ itemId, itemTitle, className }: ProblemCanvasMenuProps) {
  const [open, setOpen] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const focusOnOpenRef = useRef<'first' | 'last'>('first');
  const typeaheadRef = useRef({ text: '', at: 0 });
  const nav = useOptionalWorkspaceNavigation();
  const studyCanvasOn = useFeatureFlag('study_canvas');
  const canvasPlan = useFeaturePlanPrompt('canvas', 'problem-canvas');
  const locked = canvasPlan.locked;
  const href = problemStudyCanvasPath(itemId);

  const close = useCallback(() => setOpen(false), []);
  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: () => {
      // Escape (or a click away) from inside the menu hands focus back to the
      // chevron instead of dropping it on <body> as the menu unmounts.
      if (panelRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
      close();
    },
    anchorRef: groupRef,
    align: 'right',
    gap: 6,
  });

  const placed = pos !== null;
  useEffect(() => {
    if (!open || !placed) return;
    const items = menuItems(panelRef.current);
    const target = focusOnOpenRef.current === 'last' ? items[items.length - 1] : items[0];
    target?.focus({ preventScroll: true });
  }, [open, placed, panelRef]);

  const closeToTrigger = () => {
    if (panelRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
    setOpen(false);
  };

  const openStudyCanvas = () => {
    setOpen(false);
    if (locked) {
      canvasPlan.prompt();
      return;
    }
    if (nav) nav.enterCanvas({ view: 'ideas', canvas: itemId });
    else window.location.assign(href);
  };

  const onFaceClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.stopPropagation();
    if (!locked && opensElsewhere(event)) return;
    event.preventDefault();
    openStudyCanvas();
  };

  const sendToBoard = (kind: SendKind) => {
    setOpen(false);
    if (locked) {
      canvasPlan.prompt();
      return;
    }
    setPendingCanvasAddition({ kind, id: itemId, title: itemTitle, target: 'ideas' });
    // Outside the workspace the board is a page load away; the pending
    // addition rides along in session storage.
    if (nav) nav.enterCanvas({ view: 'ideas' });
    else window.location.assign(`${pagePath('interview')}?view=ideas`);
  };

  const openMenu = (focus: 'first' | 'last') => {
    focusOnOpenRef.current = focus;
    setOpen(true);
  };

  const onTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      openMenu(event.key === 'ArrowUp' ? 'last' : 'first');
    }
  };

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      closeToTrigger();
      return;
    }
    const items = menuItems(panelRef.current);
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    if (event.key === 'ArrowDown') next = current + 1;
    else if (event.key === 'ArrowUp') next = current < 0 ? items.length - 1 : current - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else if (event.key.length === 1 && /\S/.test(event.key) && !event.metaKey && !event.ctrlKey) {
      // Typeahead: letters jump to the next item whose title starts with them.
      const now = Date.now();
      const typed = now - typeaheadRef.current.at < 700 ? typeaheadRef.current.text : '';
      const text = typed + event.key.toLowerCase();
      typeaheadRef.current = { text, at: now };
      const ordered = [...items.slice(current + 1), ...items.slice(0, current + 1)];
      const match = ordered.find((item) =>
        (item.dataset.label ?? '').toLowerCase().startsWith(text),
      );
      if (match) next = items.indexOf(match);
    }
    if (next === null) return;
    event.preventDefault();
    // Roving keys belong to the menu, not to window-level page shortcuts.
    event.stopPropagation();
    items[(next + items.length) % items.length]?.focus();
  };

  // Pointer and keyboard share one highlight: hovering an item focuses it.
  const followPointer = (event: ReactPointerEvent<HTMLElement>) => {
    if (document.activeElement !== event.currentTarget) {
      event.currentTarget.focus({ preventScroll: true });
    }
  };

  if (!studyCanvasOn) return null;

  const lockedSuffix = locked ? PRO_LOCK_SR_SUFFIX : '';
  const faceLabel = locked
    ? `Open your study canvas — comes with ${canvasPlan.planName}${PRO_LOCK_SR_SUFFIX}`
    : 'Open your study canvas';
  const faceTitle = locked
    ? `Study canvas comes with ${canvasPlan.planName}`
    : `Your study canvas for ${itemTitle || 'this problem'} · ${NEW_TAB_KEYS} for a new tab`;

  return (
    <>
      <div
        ref={groupRef}
        role="group"
        aria-label="Study canvas"
        className={cn('canvas-split nodrag', open && 'canvas-split--open', className)}
        data-plan-locked={locked ? '' : undefined}
      >
        <a
          href={href}
          className="canvas-split__face"
          aria-label={faceLabel}
          title={faceTitle}
          onClick={onFaceClick}
          onAuxClick={(event) => {
            event.stopPropagation();
            if (!locked) return;
            event.preventDefault();
            canvasPlan.prompt();
          }}
        >
          <ProLockGlyph locked={locked}>
            <NotebookTabsIcon aria-hidden="true" />
          </ProLockGlyph>
          <span className="canvas-split__label">Canvas</span>
        </a>
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          className="canvas-split__more"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Canvas options"
          title="Canvas options"
          onClick={(event) => {
            event.stopPropagation();
            if (open) setOpen(false);
            else openMenu('first');
          }}
          onKeyDown={onTriggerKeyDown}
        >
          <ChevronDownIcon aria-hidden="true" />
        </button>
      </div>

      {open &&
        pos &&
        panelStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            aria-label="Canvas"
            style={panelStyle}
            className="canvas-menu nodrag nowheel nopan"
            onClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={onMenuKeyDown}
          >
            <div className="canvas-menu__section" role="presentation">
              <span>Your canvas</span>
              <small>{locked ? `with ${canvasPlan.planName}` : 'private · built in'}</small>
            </div>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-tone="canvas"
              data-label="Open study canvas"
              className="canvas-menu__item"
              onClick={openStudyCanvas}
              onPointerMove={followPointer}
            >
              <span className="canvas-menu__icon">
                <ProLockGlyph locked={locked}>
                  <NotebookTabsIcon aria-hidden="true" />
                </ProLockGlyph>
              </span>
              <span className="canvas-menu__text">
                <strong>
                  Open study canvas{lockedSuffix && <span className="sr-only">{lockedSuffix}</span>}
                </strong>
                <span>Problem, replay, code and doodles</span>
              </span>
            </button>
            <a
              role="menuitem"
              tabIndex={-1}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              data-tone="canvas"
              data-label="Open in a new tab"
              className="canvas-menu__item"
              onClick={(event) => {
                if (locked) {
                  event.preventDefault();
                  setOpen(false);
                  canvasPlan.prompt();
                  return;
                }
                setOpen(false);
              }}
              // A middle click fires auxclick, not click: gate it like the face.
              onAuxClick={(event) => {
                if (!locked) return;
                event.preventDefault();
                setOpen(false);
                canvasPlan.prompt();
              }}
              onPointerMove={followPointer}
            >
              <span className="canvas-menu__icon">
                <ArrowUpRightIcon aria-hidden="true" />
              </span>
              <span className="canvas-menu__text">
                <strong>
                  Open in a new tab{lockedSuffix && <span className="sr-only">{lockedSuffix}</span>}
                </strong>
                <span>Or {NEW_TAB_KEYS} Canvas</span>
              </span>
            </a>

            <div className="canvas-menu__section" role="presentation">
              <span>Send to board</span>
              <small>solo &amp; live</small>
            </div>
            {SEND_OPTIONS.map(({ kind, icon: Icon, title, hint }) => (
              <button
                key={kind}
                type="button"
                role="menuitem"
                tabIndex={-1}
                data-tone={kind}
                data-label={title}
                className="canvas-menu__item"
                onClick={() => sendToBoard(kind)}
                onPointerMove={followPointer}
              >
                <span className="canvas-menu__icon">
                  <ProLockGlyph locked={locked}>
                    <Icon aria-hidden="true" />
                  </ProLockGlyph>
                </span>
                <span className="canvas-menu__text">
                  <strong>
                    {title}
                    {lockedSuffix && <span className="sr-only">{lockedSuffix}</span>}
                  </strong>
                  <span>{hint}</span>
                </span>
              </button>
            ))}

            <div className="canvas-menu__foot" aria-hidden="true">
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd> move
              </span>
              <span>
                <kbd>↵</kbd> open
              </span>
              <span>
                <kbd>esc</kbd> close
              </span>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
