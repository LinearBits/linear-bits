import { chordHint } from '@/lib/utils/keyboard';
import { useRef, useState, type MouseEvent } from 'react';
import { formatKeys } from './IdeaBoardInfoPopover';
import { useHoverMenu, useHoverMenuDismiss } from './useHoverMenu';
import { useToolbarInStage } from './useToolbarInStage';
import type { LucideIcon } from 'lucide-react';
import {
  ChevronDownIcon,
  LayoutGridIcon,
  MoreHorizontalIcon,
  PlusIcon,
  TagsIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { IDEA_COLOR_OPTIONS } from './IdeaNodeTopPanel';
import type { IdeaKind, IdeaSection } from './ideaBoardDocument';
import { IdeaNodeActionItems, MenuItem, menuKeyDown } from './IdeaNodeActionMenu';
import type { IdeaNodeAction, IdeaNodeActionGroup } from './ideaNodeTypes';
import { SECTION_PHASE_SETS, phaseChange } from './ideaSectionActions';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import './idea-board-menu.css';

export interface SectionAddKind {
  kind: IdeaKind;
  label: string;
  icon: LucideIcon;
  run: () => void;
}

interface IdeaSectionTopPanelProps {
  section: IdeaSection;
  board: IdeaBoardApi;
  /** Every section feature; up to three `primary` ones get a button, the danger one is the bin. */
  actions: IdeaNodeAction[];
  /** Card kinds for the "Add card" menu. */
  addKinds: SectionAddKind[];
}

/** Overflow headings, worded for a frame rather than a card. */
const GROUP_LABELS: Partial<Record<IdeaNodeActionGroup, string>> = {
  edit: 'Section',
  create: 'Cards',
};

type Popover = 'colors' | 'phases' | 'add' | 'arrange' | 'more';
const ARRANGE_ACTIONS = new Set([
  'tidy',
  'fit',
  'sort-votes',
  'sort-status',
  'sort-title',
  'select-all',
]);

/**
 * Selection toolbar for a section, matching the card toolbar: colour, phase
 * presets, add a card by kind, the primary actions, an overflow with every
 * feature, delete.
 */
export function IdeaSectionTopPanel({
  section,
  board,
  actions,
  addKinds,
}: IdeaSectionTopPanelProps) {
  const [open, setOpen] = useState<Popover | null>(null);
  const menu = useHoverMenu<Popover>(setOpen);
  const panelRef = useRef<HTMLDivElement>(null);
  useToolbarInStage(panelRef);
  const name = section.title || 'Untitled';
  const label = section.label.trim();
  const primary = actions
    .filter((action) => action.primary && !action.danger && !ARRANGE_ACTIONS.has(action.id))
    .slice(0, 3);
  const arrangeActions = actions.filter((action) => ARRANGE_ACTIONS.has(action.id));
  const remove = actions.find((action) => action.danger);
  const activeColor = IDEA_COLOR_OPTIONS.find((option) => option.id === section.color);

  useHoverMenuDismiss(open !== null, panelRef, menu.close);

  const stop = (event: MouseEvent) => event.stopPropagation();
  const { toggle } = menu;

  return (
    <div
      ref={panelRef}
      className="idea-board__section-top-panel idea-section-bar nodrag"
      role="toolbar"
      aria-label={`Tools for section ${name}`}
      onPointerDown={stop}
      onClick={stop}
      onDoubleClick={stop}
    >
      <button
        type="button"
        className="idea-board__top-panel-btn"
        aria-label="Section color"
        aria-haspopup="true"
        aria-expanded={open === 'colors'}
        title={`Color: ${activeColor?.label ?? 'Blue'}`}
        disabled={!board.canEdit}
        onClick={() => toggle('colors')}
        tabIndex={!board.canEdit ? -1 : 0}
        {...menu.hover('colors', board.canEdit)}
      >
        <span className="idea-board__color-dot" style={{ backgroundColor: activeColor?.hex }} />
      </button>
      {open === 'colors' ? (
        <div
          className="idea-section-bar__pop"
          role="group"
          aria-label="Section color"
          {...menu.hover('colors')}
        >
          {IDEA_COLOR_OPTIONS.map((option) => (
            <button
              tabIndex={0}
              key={option.id}
              type="button"
              className="idea-board__color-swatch"
              data-active={section.color === option.id || undefined}
              aria-label={`Set section color to ${option.label}`}
              title={option.label}
              onClick={() => {
                board.checkpoint();
                board.updateSection(section.id, { color: option.id });
                menu.close();
              }}
            >
              <span className="idea-board__color-dot" style={{ backgroundColor: option.hex }} />
            </button>
          ))}
        </div>
      ) : null}

      <button
        type="button"
        className="idea-board__top-panel-btn"
        aria-label="Phase presets"
        aria-haspopup="menu"
        aria-expanded={open === 'phases'}
        title={label ? `Phase: ${label}` : 'Phase presets'}
        data-active={open === 'phases' || undefined}
        disabled={!board.canEdit}
        onClick={() => toggle('phases')}
        tabIndex={!board.canEdit ? -1 : 0}
        {...menu.hover('phases', board.canEdit)}
      >
        <TagsIcon size={14} />
      </button>
      {open === 'phases' ? (
        <div
          className="idea-menu idea-section-bar__menu idea-section-bar__menu--phases"
          role="menu"
          onKeyDown={menuKeyDown}
          aria-label={`Phase presets for ${name}`}
          {...menu.hover('phases')}
        >
          {SECTION_PHASE_SETS.map((set) => (
            <div key={set.id} className="idea-menu__group" role="group" aria-label={set.label}>
              <div className="idea-menu__group-label">{set.label}</div>
              {set.phases.map((phase) => {
                const dot = IDEA_COLOR_OPTIONS.find((option) => option.id === phase.color);
                return (
                  <button
                    tabIndex={0}
                    key={phase.label}
                    type="button"
                    role="menuitemradio"
                    aria-checked={label === phase.label}
                    className="idea-menu__item"
                    title={phase.description.replace(/\*\*|`/g, '')}
                    onClick={(event) => {
                      event.stopPropagation();
                      board.checkpoint();
                      board.updateSection(section.id, phaseChange(section, phase));
                      menu.close();
                    }}
                  >
                    <span className="idea-menu__icon">
                      <span
                        className="idea-board__color-dot"
                        style={{ backgroundColor: dot?.hex }}
                      />
                    </span>
                    <span className="idea-menu__text">
                      <strong>{phase.label}</strong>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          {label ? (
            <div className="idea-menu__group" role="group">
              <MenuItem
                icon={<XIcon size={14} />}
                label="Clear phase tag"
                onSelect={() => {
                  board.checkpoint();
                  board.updateSection(section.id, { label: '' });
                  menu.close();
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <span className="idea-board__top-panel-divider" aria-hidden />
      <button
        type="button"
        className="idea-board__top-panel-btn idea-section-bar__add"
        aria-label={`Add a card to ${name}`}
        aria-haspopup="menu"
        aria-expanded={open === 'add'}
        title="Add a card"
        data-active={open === 'add' || undefined}
        disabled={!board.canEdit}
        onClick={() => toggle('add')}
        tabIndex={!board.canEdit ? -1 : 0}
        {...menu.hover('add', board.canEdit)}
      >
        <PlusIcon size={14} />
        <ChevronDownIcon size={10} aria-hidden />
      </button>
      {open === 'add' ? (
        <div
          className="idea-menu idea-section-bar__menu idea-section-bar__menu--add"
          role="menu"
          onKeyDown={menuKeyDown}
          aria-label={`Card types for ${name}`}
          {...menu.hover('add')}
        >
          <div className="idea-menu__group-label">Add to section</div>
          {addKinds.map((item) => {
            const Icon = item.icon;
            return (
              <MenuItem
                key={item.kind}
                icon={<Icon size={14} />}
                label={item.label}
                onSelect={() => {
                  item.run();
                  menu.close();
                }}
              />
            );
          })}
        </div>
      ) : null}
      {arrangeActions.length ? (
        <>
          <button
            type="button"
            className="idea-board__top-panel-btn"
            aria-label={`Arrange cards in ${name}`}
            aria-haspopup="menu"
            aria-expanded={open === 'arrange'}
            title="Arrange cards in section"
            data-active={open === 'arrange' || undefined}
            onClick={() => toggle('arrange')}
            tabIndex={0}
            {...menu.hover('arrange')}
          >
            <LayoutGridIcon size={14} />
          </button>
          {open === 'arrange' ? (
            <div
              className="idea-menu idea-section-bar__menu idea-section-bar__menu--arrange"
              role="menu"
              onKeyDown={menuKeyDown}
              aria-label={`Arrange cards in ${name}`}
              {...menu.hover('arrange')}
            >
              {arrangeActions.map((action) => {
                const Icon = action.icon;
                return (
                  <MenuItem
                    key={action.id}
                    icon={<Icon size={14} />}
                    label={action.label}
                    disabled={action.disabled}
                    onSelect={() => {
                      action.run();
                      menu.close();
                    }}
                  />
                );
              })}
            </div>
          ) : null}
        </>
      ) : null}
      {primary.map((action) => {
        const Icon = action.icon;
        return (
          <button
            tabIndex={action.disabled ? -1 : 0}
            key={action.id}
            type="button"
            className="idea-board__top-panel-btn"
            data-active={action.active || undefined}
            aria-pressed={action.active === undefined ? undefined : action.active}
            aria-label={action.label}
            title={
              action.shortcut ? `${action.label} (${formatKeys(action.shortcut)})` : action.label
            }
            disabled={action.disabled}
            onClick={action.run}
          >
            <Icon size={14} />
          </button>
        );
      })}

      <span className="idea-board__top-panel-divider" aria-hidden />
      <button
        type="button"
        className="idea-board__top-panel-btn"
        aria-label={`More actions for section ${name}`}
        aria-haspopup="menu"
        aria-expanded={open === 'more'}
        title="More"
        data-active={open === 'more' || undefined}
        onClick={() => toggle('more')}
        tabIndex={0}
        {...menu.hover('more')}
      >
        <MoreHorizontalIcon size={15} />
      </button>
      {remove ? (
        <button
          tabIndex={remove.disabled ? -1 : 0}
          type="button"
          className="idea-board__top-panel-btn idea-board__top-panel-btn--danger"
          title={`Delete section, cards stay (undo with ${chordHint('⌘Z')})`}
          aria-label={`Delete section ${name}`}
          disabled={remove.disabled}
          onClick={remove.run}
        >
          <Trash2Icon size={14} />
        </button>
      ) : null}

      {open === 'more' ? (
        <div
          className="idea-menu idea-section-bar__menu"
          role="menu"
          onKeyDown={menuKeyDown}
          aria-label={`${name} actions`}
          {...menu.hover('more')}
        >
          <IdeaNodeActionItems
            actions={actions.filter((action) => !action.danger && !ARRANGE_ACTIONS.has(action.id))}
            labels={GROUP_LABELS}
            onDone={() => menu.close()}
          />
        </div>
      ) : null}
    </div>
  );
}
