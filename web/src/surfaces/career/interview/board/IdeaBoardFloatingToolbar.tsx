import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDownFromLineIcon,
  ArrowRightFromLineIcon,
  BookOpenTextIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  EraserIcon,
  HandIcon,
  LassoIcon,
  Link2Icon,
  MousePointer2Icon,
  Redo2Icon,
  SearchIcon,
  ShrinkIcon,
  SplineIcon,
  Undo2Icon,
  Wand2Icon,
  WorkflowIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { shortcutFor } from './IdeaBoardInfoPopover';
import { MenuItem, menuKeyDown } from './IdeaNodeActionMenu';
import { BoardCaret } from './BoardCaret';
import { memoWithLatestHandlers } from './memoWithLatestHandlers';
import { useHoverMenu } from './useHoverMenu';
import './idea-board-rail.css';

export type IdeaInteractionMode = 'select' | 'pan' | 'connect' | 'lasso' | 'eraser' | 'laser';

export interface IdeaBoardFloatingToolbarProps {
  canEdit: boolean;
  /** Search and the mode menu stay usable while the room is still connecting. */
  canBrowse?: boolean;
  interactionMode: IdeaInteractionMode;
  onInteractionModeChange: (mode: IdeaInteractionMode) => void;
  pendingSource: string | null;
  onCancelConnect?: (() => void) | undefined;
  onImportProblem?: (() => void) | undefined;
  onToggleComponents?: (() => void) | undefined;
  componentsOpen?: boolean | undefined;
  onOrganize: () => void;
  onAutoLayout?: ((direction: 'LR' | 'TB') => void) | undefined;
  onSpread?: (() => void) | undefined;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: (() => void) | undefined;
  onRedo?: (() => void) | undefined;
  hasContent: boolean;
}

const MODES: readonly {
  id: IdeaInteractionMode;
  label: string;
  hint: string;
  icon: LucideIcon;
  edits: boolean;
  toggles: boolean;
}[] = [
  {
    id: 'select',
    label: 'Select mode',
    hint: 'Select and move cards',
    icon: MousePointer2Icon,
    edits: false,
    toggles: false,
  },
  {
    id: 'pan',
    label: 'Pan canvas mode',
    hint: 'Pan canvas, or hold Space',
    icon: HandIcon,
    edits: false,
    toggles: false,
  },
  {
    id: 'connect',
    label: 'Connect mode',
    hint: 'Connect cards',
    icon: SplineIcon,
    edits: true,
    toggles: true,
  },
  {
    id: 'lasso',
    label: 'Lasso select mode',
    hint: 'Lasso select cards',
    icon: LassoIcon,
    edits: false,
    toggles: true,
  },
  {
    id: 'eraser',
    label: 'Eraser mode',
    hint: 'Erase cards and links',
    icon: EraserIcon,
    edits: true,
    toggles: true,
  },
  {
    id: 'laser',
    label: 'Laser pointer mode',
    hint: 'Present live',
    icon: ZapIcon,
    edits: false,
    toggles: true,
  },
];

const COLLAPSED_KEY = 'linear-pad:idea-rail-collapsed';

function initialCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(COLLAPSED_KEY);
    if (stored !== null) return stored === '1';
  } catch {
    // Storage is optional.
  }
  return typeof window !== 'undefined' && window.innerHeight < 560;
}

function RailButton({
  label,
  hint,
  active,
  disabled,
  onClick,
  children,
  ...rest
}: {
  label: string;
  hint?: string | undefined;
  active?: boolean | undefined;
  disabled?: boolean | undefined;
  onClick?: (() => void) | undefined;
  children: ReactNode;
  'aria-haspopup'?: 'menu' | undefined;
  'aria-expanded'?: boolean | undefined;
}) {
  return (
    <Tooltip label={hint ?? label} side="right">
      <button
        type="button"
        className={`idea-board__toolbar-btn ${active ? 'is-active' : ''}`}
        aria-label={label}
        aria-pressed={rest['aria-haspopup'] ? undefined : active}
        disabled={disabled}
        onClick={onClick}
        tabIndex={disabled ? -1 : 0}
        {...rest}
      >
        {children}
      </button>
    </Tooltip>
  );
}

function IdeaBoardFloatingToolbarView({
  canEdit,
  canBrowse = canEdit,
  interactionMode,
  onInteractionModeChange,
  pendingSource,
  onCancelConnect,
  onImportProblem,
  onToggleComponents,
  componentsOpen = false,
  onOrganize,
  onAutoLayout,
  onSpread,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  hasContent,
}: IdeaBoardFloatingToolbarProps) {
  const [collapsed, setCollapsedState] = useState(initialCollapsed);
  const [flyout, setFlyout] = useState<'arrange' | 'modes' | null>(null);
  const arrangeOpen = flyout === 'arrange';
  const modesOpen = flyout === 'modes';
  const menu = useHoverMenu(setFlyout);
  const railRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(false);
  const activeMode = MODES.find((mode) => mode.id === interactionMode) ?? MODES[0]!;
  const ActiveModeIcon = activeMode.icon;

  const setCollapsed = (next: boolean) => {
    setCollapsedState(next);
    menu.close();
    try {
      window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // The choice still applies for this visit.
    }
  };
  const pick = (action: () => void) => () => {
    menu.close();
    action();
  };

  useEffect(() => {
    const open = arrangeOpen || modesOpen;
    if (!open || !focusOnOpen.current) return;
    focusOnOpen.current = false;
    const selector = arrangeOpen
      ? '.idea-board__toolbar-flyout [role="menuitem"]:not(:disabled)'
      : '.idea-board__modes-menu [role="menuitem"]:not(:disabled)';
    railRef.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }, [arrangeOpen, modesOpen]);
  useLayoutEffect(() => {
    if (!arrangeOpen) return;
    const panel = railRef.current?.querySelector<HTMLElement>('.idea-board__toolbar-flyout');
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const overflow = rect.bottom - (window.innerHeight - 8);
    if (overflow > 0) panel.style.translate = `0 ${-Math.min(overflow, rect.top - 8)}px`;
  }, [arrangeOpen]);
  useEffect(() => {
    if (!arrangeOpen && !modesOpen) return;
    const outside = (event: PointerEvent) => {
      if (!railRef.current?.contains(event.target as Node)) menu.close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      menu.close();
    };
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [arrangeOpen, modesOpen, menu]);

  return (
    <div
      ref={railRef}
      className="idea-board__floating-toolbar idea-dock nodrag"
      data-collapsed={collapsed || undefined}
    >
      <section
        className="idea-dock__panel idea-dock__panel--basics"
        role="toolbar"
        aria-label="Board tools"
        aria-orientation="vertical"
      >
        <div className="idea-dock__grid" role="group" aria-label="Canvas mode">
          <div className="idea-rail__anchor" {...menu.hover('modes', true)}>
            <RailButton
              label="Canvas mode"
              hint={`${activeMode.hint} · choose another mode`}
              active={interactionMode !== 'select' || modesOpen}
              aria-haspopup="menu"
              aria-expanded={modesOpen}
              onClick={() => {
                focusOnOpen.current = !modesOpen;
                menu.toggle('modes');
              }}
            >
              <ActiveModeIcon size={16} />
              <span className="idea-dock__mode-caret" aria-hidden>
                <BoardCaret open={modesOpen} />
              </span>
            </RailButton>
            {modesOpen ? (
              <div
                className="idea-board__toolbar-flyout idea-menu idea-rail__menu idea-board__modes-menu"
                role="menu"
                aria-label="Canvas modes"
                onKeyDown={menuKeyDown}
              >
                {MODES.map((mode) => {
                  const Icon = mode.icon;
                  return (
                    <MenuItem
                      key={mode.id}
                      icon={<Icon size={14} />}
                      label={mode.label}
                      disabled={mode.edits && !canEdit}
                      checked={interactionMode === mode.id}
                      onSelect={pick(() =>
                        onInteractionModeChange(
                          mode.toggles && interactionMode === mode.id ? 'select' : mode.id,
                        ),
                      )}
                    />
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
        <div className="idea-board__toolbar-sep" aria-hidden />
        <div className="idea-dock__grid" role="group" aria-label="Canvas actions">
          <RailButton
            label="Import problem"
            hint="Import a problem with all of its study cards and sections"
            disabled={!canEdit || !onImportProblem}
            onClick={onImportProblem}
          >
            <BookOpenTextIcon size={16} />
          </RailButton>
          <RailButton
            label="Search components"
            hint={`Find a card or app page (${shortcutFor('Components')})`}
            active={componentsOpen}
            disabled={!canBrowse || !onToggleComponents}
            onClick={onToggleComponents}
          >
            <SearchIcon size={16} />
          </RailButton>
          {!collapsed ? (
            <div className="idea-rail__anchor" {...menu.hover('arrange', canEdit)}>
              <RailButton
                label="Arrange board"
                hint="Auto-layout, spread and tidy"
                active={arrangeOpen}
                disabled={!canEdit}
                aria-haspopup="menu"
                aria-expanded={arrangeOpen}
                onClick={() => {
                  focusOnOpen.current = !arrangeOpen;
                  menu.toggle('arrange');
                }}
              >
                <WorkflowIcon size={16} />
              </RailButton>
              {arrangeOpen ? (
                <div
                  className="idea-board__toolbar-flyout idea-menu idea-rail__menu"
                  role="menu"
                  onKeyDown={menuKeyDown}
                  aria-label="Arrange board"
                >
                  {onAutoLayout ? (
                    <>
                      <MenuItem
                        icon={<ArrowRightFromLineIcon size={14} />}
                        label="Auto-layout left to right"
                        disabled={!hasContent}
                        onSelect={pick(() => onAutoLayout('LR'))}
                      />
                      <MenuItem
                        icon={<ArrowDownFromLineIcon size={14} />}
                        label="Auto-layout top to bottom"
                        disabled={!hasContent}
                        onSelect={pick(() => onAutoLayout('TB'))}
                      />
                    </>
                  ) : null}
                  {onSpread ? (
                    <MenuItem
                      icon={<ShrinkIcon size={14} />}
                      label="Spread overlapping cards"
                      disabled={!hasContent}
                      onSelect={pick(onSpread)}
                    />
                  ) : null}
                  <MenuItem
                    icon={<Wand2Icon size={14} />}
                    label="Tidy into sections"
                    disabled={!hasContent}
                    onSelect={pick(onOrganize)}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
          {pendingSource ? (
            <RailButton
              label="Cancel connection"
              hint="Connecting cards — click to cancel"
              active
              onClick={onCancelConnect}
            >
              <Link2Icon size={16} className="animate-pulse" />
            </RailButton>
          ) : null}
        </div>
        <div className="idea-board__toolbar-sep" aria-hidden />
        <div className="idea-dock__grid" role="group" aria-label="History">
          <RailButton
            label="Undo"
            hint={`Undo (${shortcutFor('Undo')})`}
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Undo2Icon size={15} />
          </RailButton>
          {!collapsed ? (
            <RailButton
              label="Redo"
              hint={`Redo (${shortcutFor('Redo')})`}
              disabled={!canRedo}
              onClick={onRedo}
            >
              <Redo2Icon size={15} />
            </RailButton>
          ) : null}
        </div>
        <button
          tabIndex={0}
          type="button"
          className="idea-rail__collapse"
          aria-label={collapsed ? 'Expand tool rail' : 'Collapse tool rail'}
          title={collapsed ? 'Show all canvas tools' : 'Show essential canvas controls'}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <ChevronsRightIcon size={13} /> : <ChevronsLeftIcon size={13} />}
        </button>
      </section>
    </div>
  );
}

export const IdeaBoardFloatingToolbar = memoWithLatestHandlers(IdeaBoardFloatingToolbarView);
