import { chordHint } from '@/lib/utils/keyboard';
import { useRef, useState, type MouseEvent } from 'react';
import {
  CheckIcon,
  LayoutGridIcon,
  Link2Icon,
  MoreHorizontalIcon,
  PinIcon,
  PinOffIcon,
  ScalingIcon,
  Trash2Icon,
} from 'lucide-react';
import { formatKeys } from './IdeaBoardInfoPopover';
import type { IdeaColor, IdeaShape } from './ideaBoardDocument';
import { IdeaNodeActionItems, MenuItem, menuKeyDown } from './IdeaNodeActionMenu';
import { arrangeFromNode } from './ideaNodeCommonActions';
import { IdeaNodeSizePicker } from './IdeaNodeSizePicker';
import type { IdeaNodeAction, IdeaNodeBodyProps } from './ideaNodeTypes';
import { nodeKind } from './ideaNodeKinds';
import { IDEA_SHAPE_OPTIONS, shapeAllowed } from './IdeaNoteShape';
import { isLocked } from './ideaBoardNavigation';
import { focusCard } from './ideaCardBodyKit';
import { useFormatDockClaimed, useFormatDockSlot } from './ideaFormatDock';
import { useHoverMenu, useHoverMenuDismiss } from './useHoverMenu';
import { useToolbarInStage } from './useToolbarInStage';
import './idea-node.css';

const color = (id: IdeaColor, label: string) => ({
  id,
  label,
  // The colour itself lives once, as a CSS token (idea-node.css).
  hex: `var(--idea-color-${id})`,
});

/** Card and section colours. `hex` is any CSS colour: the token's var(). */
export const IDEA_COLOR_OPTIONS: { id: IdeaColor; label: string; hex: string }[] = [
  color('sun', 'Yellow'),
  color('sky', 'Blue'),
  color('mint', 'Green'),
  color('rose', 'Pink'),
  color('lavender', 'Purple'),
  color('amber', 'Orange'),
];

interface IdeaNodeTopPanelProps {
  props: IdeaNodeBodyProps;
  /** Kind actions first, then the shared ones; `primary` ones get a button. */
  actions: IdeaNodeAction[];
  pendingSource: string | null;
  onConnect: (id: string) => void;
  onDelete: (id: string) => void;
  /**
   * The card's header carries its type chip (every card at full size): the
   * toolbar leaves type out and keeps "Turn into" out of its overflow.
   */
  typeInHeader?: boolean | undefined;
}

/**
 * Selection toolbar for one card: colour, the kind's primary actions, connect,
 * an overflow with every feature, delete. Compact by design — anything that is
 * not one click away lives in the overflow (and the right-click menu).
 *
 * While a text card is being written it turns into that card's writing bar:
 * colour, the editor's formatting (docked here through ideaFormatDock), the
 * overflow and Done — connect, pin and delete wait until the words are in.
 */
export function IdeaNodeTopPanel({
  props,
  actions,
  pendingSource,
  onConnect,
  onDelete,
  typeInHeader = false,
}: IdeaNodeTopPanelProps) {
  const { note, board, editing } = props;
  const [open, setOpen] = useState<'colors' | 'kind' | 'resize' | 'more' | null>(null);
  const menu = useHoverMenu<'colors' | 'kind' | 'resize' | 'more'>(setOpen);
  const panelRef = useRef<HTMLDivElement>(null);
  useToolbarInStage(panelRef);
  const name = note.title || 'note';
  const locked = isLocked(note);
  const primary = actions.filter((action) => action.primary).slice(0, 3);
  const pin = actions.find((action) => action.id === 'pin');
  const conversions = actions.filter((action) => action.group === 'convert');
  const KindIcon = nodeKind(note.kind).icon;
  const activeColor = IDEA_COLOR_OPTIONS.find((option) => option.id === note.color);

  useHoverMenuDismiss(open !== null, panelRef, menu.close);
  // Offered for the whole edit, so a lazily loaded editor finds it on its
  // first render; shown once an editor claims it (a document card does not).
  const dockSlot = useFormatDockSlot(note.id);
  const writing = useFormatDockClaimed(note.id) && editing && board.canEdit;

  const stop = (event: MouseEvent) => event.stopPropagation();

  return (
    <div
      ref={panelRef}
      className="idea-board__node-top-panel idea-node-bar nodrag"
      role="toolbar"
      aria-label={`Tools for note ${note.title || 'Untitled'}`}
      onPointerDown={stop}
      onClick={stop}
      onDoubleClick={stop}
    >
      <button
        type="button"
        className="idea-board__top-panel-btn"
        aria-label="Card color"
        aria-haspopup="true"
        aria-expanded={open === 'colors'}
        title={`Color: ${activeColor?.label ?? 'Yellow'}`}
        disabled={!board.canEdit}
        onClick={() => menu.toggle('colors')}
        tabIndex={!board.canEdit ? -1 : 0}
        {...menu.hover('colors', board.canEdit)}
      >
        <span className="idea-board__color-dot" style={{ backgroundColor: activeColor?.hex }} />
      </button>
      {open === 'colors' ? (
        <div
          className="idea-node-bar__pop idea-node-bar__colors"
          role="group"
          aria-label="Card color"
          {...menu.hover('colors')}
        >
          {IDEA_COLOR_OPTIONS.map((option) => (
            <button
              tabIndex={0}
              key={option.id}
              type="button"
              className="idea-board__color-swatch"
              data-active={note.color === option.id || undefined}
              aria-label={`Set color to ${option.label}`}
              title={option.label}
              onClick={() => {
                board.checkpoint();
                board.updateNote(note.id, { color: option.id });
                menu.close();
              }}
            >
              <span className="idea-board__color-dot" style={{ backgroundColor: option.hex }} />
            </button>
          ))}
        </div>
      ) : null}

      {editing && board.canEdit ? (
        <>
          {writing ? <span className="idea-board__top-panel-divider" aria-hidden /> : null}
          <div ref={dockSlot} className="idea-node-bar__format" hidden={!writing} />
        </>
      ) : null}
      {!writing && !typeInHeader && conversions.length ? (
        <>
          <button
            type="button"
            className="idea-board__top-panel-btn"
            aria-label="Change card type"
            aria-haspopup="menu"
            aria-expanded={open === 'kind'}
            title={`Type: ${nodeKind(note.kind).label}`}
            data-active={open === 'kind' || undefined}
            disabled={!board.canEdit}
            onClick={() => menu.toggle('kind')}
            tabIndex={!board.canEdit ? -1 : 0}
            {...menu.hover('kind', board.canEdit)}
          >
            <KindIcon size={14} />
          </button>
          {open === 'kind' ? (
            <div
              className="idea-menu idea-node-bar__menu idea-node-bar__kind-menu"
              role="menu"
              aria-label={`Change type of ${name}`}
              onKeyDown={menuKeyDown}
              {...menu.hover('kind')}
            >
              <div className="idea-menu__group-label">{nodeKind(note.kind).label} · turn into</div>
              {conversions.map((action) => {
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
      {!writing && primary.length ? (
        <span className="idea-board__top-panel-divider" aria-hidden />
      ) : null}
      {(writing ? [] : primary).map((action) => {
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
      {writing ? null : (
        <>
          <button
            tabIndex={!board.canEdit ? -1 : 0}
            type="button"
            className="idea-board__top-panel-btn"
            data-active={pendingSource === note.id || undefined}
            title={
              pendingSource === note.id
                ? 'Cancel connection'
                : pendingSource
                  ? 'Connect here'
                  : 'Connect — or drag a + knob'
            }
            aria-label={
              pendingSource === note.id
                ? 'Cancel connection'
                : pendingSource
                  ? `Connect to ${name}`
                  : `Connect ${name} to another note`
            }
            disabled={!board.canEdit}
            onClick={() => onConnect(note.id)}
          >
            <Link2Icon size={14} />
          </button>
          {pin ? (
            <button
              tabIndex={pin.disabled ? -1 : 0}
              type="button"
              className="idea-board__top-panel-btn"
              data-active={pin.active || undefined}
              aria-pressed={!!pin.active}
              aria-label={`${pin.active ? 'Unpin' : 'Pin'} ${name}`}
              title={pin.active ? 'Unpin (X)' : 'Pin to the tray (X)'}
              disabled={pin.disabled}
              onClick={pin.run}
            >
              {pin.active ? <PinOffIcon size={14} /> : <PinIcon size={14} />}
            </button>
          ) : null}
          <button
            type="button"
            className="idea-board__top-panel-btn"
            data-testid="node-resize-btn"
            aria-label={`Resize ${name}`}
            aria-haspopup="menu"
            aria-expanded={open === 'resize'}
            title="Size: S · M · L · Wide · Tall · W × H"
            data-active={open === 'resize' || undefined}
            disabled={!board.canEdit || locked}
            onClick={() => menu.toggle('resize')}
            tabIndex={!board.canEdit || locked ? -1 : 0}
            {...menu.hover('resize', board.canEdit && !locked)}
          >
            <ScalingIcon size={14} />
          </button>
          {open === 'resize' ? (
            <div
              className="idea-menu idea-node-bar__menu idea-node-bar__resize-menu"
              role="menu"
              aria-label={`Resize ${name}`}
              data-testid="node-resize-menu"
              onKeyDown={menuKeyDown}
              // Typing a width or height pins the menu: drifting off it keeps the draft.
              onFocus={() => menu.pin('resize')}
              {...menu.hover('resize')}
            >
              <div className="idea-menu__group-label">Card size</div>
              <IdeaNodeSizePicker props={props} onDone={menu.close} />
            </div>
          ) : null}
          <button
            tabIndex={!board.canEdit ? -1 : 0}
            type="button"
            className="idea-board__top-panel-btn"
            data-testid="node-arrange-btn"
            aria-label={`Arrange cards connected to ${name}`}
            title="Arrange connected cards"
            disabled={!board.canEdit}
            onClick={() => {
              arrangeFromNode(props, 'LR');
            }}
          >
            <LayoutGridIcon size={14} />
          </button>
        </>
      )}
      <button
        type="button"
        className="idea-board__top-panel-btn"
        aria-label={`More actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open === 'more'}
        title="More"
        data-active={open === 'more' || undefined}
        onClick={() => menu.toggle('more')}
        tabIndex={0}
        {...menu.hover('more')}
      >
        <MoreHorizontalIcon size={15} />
      </button>
      {writing ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-board__top-panel-btn idea-node-bar__done"
          aria-label={`Done editing ${name}`}
          title={`Done (Esc · ${chordHint('⌘⏎')})`}
          // Keeps the caret in the editor until the edit ends (no blur first).
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            props.setEditing(false);
            focusCard(panelRef.current);
          }}
        >
          <CheckIcon size={13} strokeWidth={2.6} aria-hidden />
          Done
        </button>
      ) : (
        <button
          tabIndex={!board.canEdit || locked ? -1 : 0}
          type="button"
          className="idea-board__top-panel-btn idea-board__top-panel-btn--danger"
          title={locked ? 'Locked — unlock to delete' : `Delete (undo with ${chordHint('⌘Z')})`}
          aria-label={`Delete ${name}`}
          disabled={!board.canEdit || locked}
          onClick={() => onDelete(note.id)}
        >
          <Trash2Icon size={14} />
        </button>
      )}

      {open === 'more' ? (
        <div
          ref={(menu) => {
            // Move focus into the menu when it opens.
            if (menu && !menu.contains(document.activeElement))
              menu.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus({
                preventScroll: true,
              });
          }}
          onKeyDown={menuKeyDown}
          className="idea-menu idea-node-bar__menu"
          role="menu"
          {...menu.hover('more')}
          aria-label={`${note.title || 'Untitled note'} actions`}
        >
          {shapeAllowed(note.kind) ? (
            <label className="idea-node-bar__field">
              <span>Shape</span>
              <select
                value={note.shape}
                aria-label="Card shape"
                disabled={!board.canEdit}
                onChange={(event) =>
                  board.updateNote(note.id, { shape: event.target.value as IdeaShape })
                }
              >
                {IDEA_SHAPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <IdeaNodeActionItems
            actions={
              conversions.length ? actions.filter((action) => action.group !== 'convert') : actions
            }
            onDone={() => menu.close()}
          />
        </div>
      ) : null}
    </div>
  );
}
