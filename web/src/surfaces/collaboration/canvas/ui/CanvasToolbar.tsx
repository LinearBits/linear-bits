import {
  forwardRef,
  memo,
  useCallback,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Hand,
  Lock,
  Magnet,
  MessageSquarePlus,
  MousePointer2,
  Undo2,
  Redo2,
  LayoutDashboard,
  LayoutGrid,
  PanelRight,
  Plus,
  Sparkles,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@/lib/hooks/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import {
  useWorkspaceCanvasAdd,
  useWorkspaceCanvasHud,
  useWorkspaceChrome,
  useWorkspaceNavigation,
} from '@/store/workspace';
import { GlobalCodeLanguageSelect } from '@/shell/chrome/GlobalCodeLanguageSelect';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  setCommentPlacing,
  useCommentPlacing,
} from '@/surfaces/collaboration/collab/commentPlacement';
import {
  canWriteComments,
  commentsLockedIn,
} from '@/surfaces/collaboration/collab/state/useCommentState';
import { nodeIcon } from '@/components/shared/nodeui/panelIcons';
import { CanvasAddMenu } from './CanvasAddMenu';
import { RADIUS_SHELL } from '@/components/shared/nodeui';
import { AlignDropdown } from './CanvasTools';
import { InterviewInvitePopover } from './InterviewInvitePopover';

interface CanvasToolbarProps {
  lock: boolean;
  onToggleLock: () => void;
  onTidy: () => void;
  /** Sit in the canvas header instead of floating over the board. */
  placement?: 'float' | 'header';
}

/** Square icon button shared by every canvas toolbar control (and its popover triggers). */
const CANVAS_TOOLBAR_BTN =
  'canvas-toolbar__button grid size-8 shrink-0 place-items-center rounded-md text-ink2 transition-colors focus-visible:outline-accent pointer-coarse:size-11 hover:bg-panel2 hover:text-ink disabled:pointer-events-none disabled:opacity-40';

const ACTIVE_BTN =
  'canvas-toolbar__button--active bg-accentbg text-accent ring-1 ring-accent/30 shadow-theme-xs';

interface ToolbarButtonProps {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /** Toggle state — sets aria-pressed and the active style. */
  pressed?: boolean;
  /** Popover state — sets aria-expanded and the active style. */
  expanded?: boolean;
  controls?: string;
  disabled?: boolean;
}

const ToolbarButton = memo(
  forwardRef<HTMLButtonElement, ToolbarButtonProps>(function ToolbarButton(
    { label, icon, onClick, pressed, expanded, controls, disabled },
    ref,
  ) {
    return (
      <Tooltip label={label}>
        <button
          ref={ref}
          type="button"
          aria-label={label}
          aria-haspopup={controls ? 'dialog' : undefined}
          aria-controls={expanded ? controls : undefined}
          {...(pressed !== undefined ? { 'aria-pressed': pressed } : {})}
          {...(expanded !== undefined ? { 'aria-expanded': expanded } : {})}
          disabled={disabled}
          onClick={onClick}
          className={cn(CANVAS_TOOLBAR_BTN, (pressed || expanded) && ACTIVE_BTN)}
        >
          {icon}
        </button>
      </Tooltip>
    );
  }),
);

function ToolbarDivider() {
  return <span className="canvas-toolbar__divider mx-1 h-4 w-px shrink-0 bg-edge" aria-hidden />;
}

function navigateTools(event: KeyboardEvent<HTMLDivElement>) {
  const bar = event.currentTarget;
  if (
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    !(event.target instanceof HTMLButtonElement) ||
    !bar.contains(event.target) ||
    !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
  )
    return;
  const buttons = Array.from(bar.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  const current = buttons.indexOf(event.target);
  if (current < 0) return;
  const rtl = getComputedStyle(bar).direction === 'rtl';
  const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1;
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : (current + step + buttons.length) % buttons.length;
  event.preventDefault();
  event.stopPropagation();
  buttons[next]?.focus();
}

function ToolbarGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="canvas-toolbar__group flex shrink-0 items-center gap-0.5"
    >
      {children}
    </div>
  );
}

/**
 * Canvas toolbar for the freeform problem canvas: add and invite, then Move
 * (Select / Hand), Mark (comments in a live session), Arrange, and History.
 */
export const CanvasToolbar = memo(function CanvasToolbar({
  lock,
  onToggleLock,
  onTidy,
  placement = 'float',
}: CanvasToolbarProps) {
  const { present, rightOpen, setRightOpen } = useWorkspaceChrome();
  const canvasAdd = useWorkspaceCanvasAdd();
  const canvasHud = useWorkspaceCanvasHud();
  const { mode } = useWorkspaceNavigation();
  const [addOpen, setAddOpen] = useState(false);
  const addPanelId = useId();
  const addTriggerRef = useRef<HTMLButtonElement>(null);

  const closeAdd = useCallback(() => setAddOpen(false), []);

  const addPopover = useAnchoredPopover({
    open: addOpen,
    onClose: closeAdd,
    align: 'right',
    panelWidth: 288,
    anchorRef: addTriggerRef,
    gap: 4,
  });
  useFocusTrap(addOpen && canvasAdd != null && addPopover.pos !== null, addPopover.panelRef, {
    onEscape: closeAdd,
    restoreFocusRef: addTriggerRef,
  });

  const snap = canvasHud?.snap ?? false;
  const setSnap = canvasHud?.setSnap;
  const handTool = canvasHud?.handTool ?? false;
  const setHandTool = canvasHud?.setHandTool;
  const tools = canvasHud?.tools;
  const collab = useCanvasCollabOptional();
  const canComment =
    !!collab?.isCollaborating && canWriteComments(collab.role, commentsLockedIn(collab.session));
  const commentPlacing = useCommentPlacing();

  const handleToggleSnap = useCallback(() => {
    setSnap?.(!snap);
  }, [setSnap, snap]);

  const handleToggleRightOpen = useCallback(() => {
    setRightOpen(!rightOpen);
  }, [setRightOpen, rightOpen]);

  if (present || !canvasHud || !setSnap || !tools) return null;
  const showAdd = mode === 'visualize' && canvasAdd != null;
  const hasAddItems =
    (canvasAdd?.addableKinds.length ?? 0) > 0 ||
    (canvasAdd?.addableEffects?.length ?? 0) > 0 ||
    canvasAdd?.openAddAssetModal != null;
  const showLayoutActions = placement !== 'header';

  return (
    <div
      role="toolbar"
      aria-label="Canvas tools"
      onKeyDown={navigateTools}
      className={cn(
        'canvas-toolbar nodrag nopan nowheel flex min-w-0 items-center gap-0.5 overflow-x-auto overscroll-x-contain scroll-px-1 [scrollbar-width:thin] [&>*]:shrink-0',
        placement === 'header'
          ? 'canvas-toolbar--header max-w-full py-0.5'
          : cn(
              'canvas-toolbar--float absolute end-3 top-3 z-20 max-w-[calc(100%-1.5rem)] p-1',
              RADIUS_SHELL,
            ),
      )}
    >
      {placement !== 'header' && (
        <div className="flex items-center gap-1.5 px-2 py-0.5 border-e border-edge/60 me-0.5 select-none">
          <svg className="h-3.5 w-3.5 text-accent" viewBox="0 0 16 16" fill="none">
            <rect
              x="2"
              y="2"
              width="5"
              height="5"
              rx="1.5"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <rect
              x="9"
              y="2"
              width="5"
              height="5"
              rx="1.5"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <rect
              x="2"
              y="9"
              width="5"
              height="5"
              rx="1.5"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle cx="11.5" cy="11.5" r="2.5" fill="currentColor" className="animate-pulse" />
          </svg>
          <span className="font-mono text-2xs font-bold uppercase tracking-wider text-ink3 hidden sm:inline">
            STUDIO
          </span>
        </div>
      )}
      <GlobalCodeLanguageSelect className="me-0.5 pointer-coarse:min-h-11 pointer-coarse:text-base" />
      {showAdd && hasAddItems && (
        <div className="relative">
          <ToolbarButton
            ref={addTriggerRef}
            label="Add panel"
            icon={<Plus className="h-4 w-4" />}
            expanded={addOpen}
            controls={addPanelId}
            onClick={() => setAddOpen((o) => !o)}
          />
          {addOpen &&
            canvasAdd &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={addPopover.panelRef}
                id={addPanelId}
                role="dialog"
                aria-label="Add panel"
                style={addPopover.panelStyle}
                className={cn(
                  'canvas-toolbar__popover canvas-toolbar__popover--add fixed z-[80] max-h-[min(28rem,65dvh)] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain border border-edge bg-panel shadow-[var(--shadow-lg)]',
                  RADIUS_SHELL,
                  !addPopover.pos && 'invisible',
                )}
              >
                <CanvasAddMenu
                  onClose={closeAdd}
                  browse={canvasAdd.openAddAssetModal}
                  panels={canvasAdd.addableKinds.map((kind) => ({
                    id: kind.id,
                    title: kind.title,
                    icon: nodeIcon(kind.id),
                    run: () => canvasAdd.onAddKind(kind.id),
                  }))}
                  effects={(canvasAdd.addableEffects ?? []).map((effect) => ({
                    id: effect.id,
                    title: effect.title,
                    icon: <Sparkles className="size-3.5" />,
                    run: () => canvasAdd.onAddEffect?.(effect.id),
                  }))}
                />
              </div>,
              document.body,
            )}
        </div>
      )}

      <InterviewInvitePopover btnClass={CANVAS_TOOLBAR_BTN} />

      {setHandTool ? (
        <>
          <ToolbarDivider />
          <ToolbarGroup label="Move">
            <ToolbarButton
              label="Select — drag panels to move them (V)"
              icon={<MousePointer2 className="h-4 w-4" />}
              pressed={!handTool}
              onClick={() => setHandTool(false)}
            />
            <ToolbarButton
              label="Hand — drag anywhere to pan (H)"
              icon={<Hand className="h-4 w-4" />}
              pressed={handTool}
              onClick={() => setHandTool(true)}
            />
          </ToolbarGroup>
        </>
      ) : null}

      {canComment ? (
        <>
          <ToolbarDivider />
          <ToolbarGroup label="Mark">
            <ToolbarButton
              label={commentPlacing ? 'Cancel comment' : 'Add a comment'}
              icon={<MessageSquarePlus className="h-4 w-4" />}
              pressed={commentPlacing}
              onClick={() => setCommentPlacing(!commentPlacing)}
            />
          </ToolbarGroup>
        </>
      ) : null}

      <ToolbarDivider />
      <ToolbarGroup label="Arrange">
        {showLayoutActions ? (
          <>
            <ToolbarButton
              label="Tidy layout"
              icon={<LayoutGrid className="h-4 w-4" />}
              onClick={onTidy}
            />
            {mode === 'visualize' && (
              <ToolbarButton
                label="Fill canvas — tile all panels to fill the view"
                icon={<LayoutDashboard className="h-4 w-4" />}
                onClick={() => canvasHud.onFillCanvas()}
              />
            )}
          </>
        ) : null}
        <ToolbarButton
          label={snap ? 'Disable snap to grid' : 'Snap to grid'}
          icon={<Magnet className="h-4 w-4" />}
          pressed={snap}
          onClick={handleToggleSnap}
        />
        <ToolbarButton
          label={lock ? 'Unlock canvas' : 'Lock canvas'}
          icon={<Lock className="h-4 w-4" />}
          pressed={lock}
          onClick={onToggleLock}
        />
        {tools.selCount >= 2 && (
          <AlignDropdown
            selCount={tools.selCount}
            onAlign={tools.onAlign}
            onDistribute={tools.onDistribute}
            triggerClassName={CANVAS_TOOLBAR_BTN}
          />
        )}
      </ToolbarGroup>

      <ToolbarDivider />
      <ToolbarGroup label="History">
        <ToolbarButton
          label="Undo"
          icon={<Undo2 className="h-4 w-4" />}
          disabled={!tools.canUndo}
          onClick={tools.onUndo}
        />
        <ToolbarButton
          label="Redo"
          icon={<Redo2 className="h-4 w-4" />}
          disabled={!tools.canRedo}
          onClick={tools.onRedo}
        />
      </ToolbarGroup>

      <ToolbarDivider />

      <ToolbarButton
        label={rightOpen ? 'Close sidebar' : 'Open sidebar'}
        icon={<PanelRight className="h-4 w-4" />}
        pressed={rightOpen}
        onClick={handleToggleRightOpen}
      />
    </div>
  );
});
