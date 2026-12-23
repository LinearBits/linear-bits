/**
 * Board settings: one dialog, vertical tabs. Board-wide preferences (canvas,
 * connections, shortcuts), the selected card or section, a tab per card kind
 * (what it is, the color new ones start with, how many are on the board)
 * and a tab per Session Toolkit tool (pin it, open it). Canvas and kind
 * defaults are this viewer's own (`useBoardAppearance`); card and section
 * edits are board edits and sync like any other.
 */
import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type SyntheticEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  CableIcon,
  FilesIcon,
  FrameIcon,
  Grid3x3Icon,
  KeyboardIcon,
  MousePointerClickIcon,
  SearchIcon,
  Settings2Icon,
  XIcon,
} from 'lucide-react';
import { TOOLKIT_CATALOG, type ToolkitToolId } from '../toolkit/toolkitCatalog';
import type { IdeaKind, IdeaSection } from './ideaBoardDocument';
import { useChromeDismiss, useChromeFocus } from './IdeaBoardInfoPopover';
import { nodeKind, settingsKinds } from './ideaNodeKinds';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { trapDialogTab } from './ideaCardBodyKit';
import {
  CanvasPanel,
  LinksPanel,
  PagesPanel,
  ShortcutsPanel,
} from './settings/BoardSettingsPanels';
import {
  CardPanel,
  KindPanel,
  SectionPanel,
  ToolPanel,
} from './settings/SelectionAndCatalogPanels';
import { TEXT_ENTRY, type BoardSettingsTab, type TabEntry } from './settings/settingsConstants';
import './idea-board-chrome.css';
import './idea-board-settings.css';

export type { BoardSettingsTab };

export interface IdeaBoardSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  initialTab?: BoardSettingsTab | undefined;
  board: IdeaBoardApi;
  /** Body props for the selected card (its "This card" tab), when one is selected. */
  cardProps?: IdeaNodeBodyProps | null | undefined;
  section?: IdeaSection | null | undefined;
  /** Select every card in `ids` (the kind tabs' "Select all"). */
  onSelectCards?: ((ids: string[]) => void) | undefined;
  /** Put the card in a section's frame (or lift it out with `null`). */
  onMoveToSection?: ((noteId: string, sectionId: string | null) => void) | undefined;
  /** False on boards that hide the tool rail (an interview's candidate view). */
  tools?: boolean | undefined;
}

export function IdeaBoardSettingsDialog(props: IdeaBoardSettingsDialogProps) {
  if (!props.open || typeof document === 'undefined') return null;
  return createPortal(<SettingsDialog {...props} />, document.body);
}

const stop = (event: SyntheticEvent) => event.stopPropagation();

function SettingsDialog({
  onClose,
  initialTab,
  board,
  cardProps,
  section,
  onSelectCards,
  onMoveToSection,
  tools = true,
}: IdeaBoardSettingsDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [query, setQuery] = useState('');
  // Text settings commit on blur. Esc and an outside press are caught before
  // the field sees them, and a removed field does not blur in every browser:
  // blur it first so a typed title is saved, not dropped with the dialog.
  const close = useCallback(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && dialogRef.current?.contains(active)) active.blur();
    onClose();
  }, [onClose]);
  useChromeDismiss(true, close, dialogRef);
  useChromeFocus(true, dialogRef);

  const tabs = useMemo<TabEntry[]>(() => {
    const list: TabEntry[] = [
      { id: 'canvas', label: 'Canvas', icon: Grid3x3Icon, group: 'Board' },
      { id: 'links', label: 'Connections', icon: CableIcon, group: 'Board' },
      { id: 'pages', label: 'Pages', icon: FilesIcon, group: 'Board' },
      { id: 'shortcuts', label: 'Shortcuts', icon: KeyboardIcon, group: 'Board' },
    ];
    if (cardProps)
      list.push({
        id: 'card',
        label: cardProps.note.title || 'Untitled card',
        hint: nodeKind(cardProps.note.kind).label,
        icon: MousePointerClickIcon,
        group: 'Selection',
      });
    if (section)
      list.push({
        id: 'section',
        label: section.title || 'Untitled section',
        hint: 'Section',
        icon: FrameIcon,
        group: 'Selection',
      });
    for (const module of settingsKinds())
      list.push({
        id: `kind:${module.kind}`,
        label: module.label,
        icon: module.icon,
        group: 'Cards',
      });
    if (tools)
      for (const tool of TOOLKIT_CATALOG)
        list.push({ id: `tool:${tool.id}`, label: tool.title, icon: tool.icon, group: 'Tools' });
    return list;
  }, [cardProps, section, tools]);

  const [active, setActive] = useState<BoardSettingsTab>(() =>
    initialTab && tabs.some((tab) => tab.id === initialTab)
      ? initialTab
      : cardProps
        ? 'card'
        : 'canvas',
  );
  // The selected card may go away (deleted by someone else) while the dialog is open.
  const current = tabs.some((tab) => tab.id === active) ? active : 'canvas';

  const needle = query.trim().toLowerCase();
  const visible = needle
    ? tabs.filter((tab) =>
        `${tab.label} ${tab.group} ${tab.hint ?? ''}`.toLowerCase().includes(needle),
      )
    : tabs;
  const groups = [...new Set(visible.map((tab) => tab.group))];
  const activeTab = tabs.find((tab) => tab.id === current)!;
  const currentTabRendered = visible.some((tab) => tab.id === current);

  const tabRefs = useRef(new Map<BoardSettingsTab, HTMLButtonElement>());
  const moveTab = (event: KeyboardEvent<HTMLElement>) => {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key) || !visible.length) return;
    event.preventDefault();
    const at = visible.findIndex((tab) => tab.id === current);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? visible.length - 1
          : (at + (event.key === 'ArrowDown' ? 1 : -1) + visible.length) % visible.length;
    const tab = visible[next]!;
    setActive(tab.id);
    tabRefs.current.get(tab.id)?.focus();
  };

  return (
    // React events bubble through the portal into the board; keep them here.
    <div
      className="idea-chrome-gallery-backdrop"
      onPointerDown={stop}
      onMouseDown={stop}
      onClick={stop}
      onDoubleClick={stop}
      onContextMenu={stop}
      onWheel={stop}
    >
      <div
        ref={dialogRef}
        className="idea-settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          // Board shortcuts (N, Delete…) must not fire while working in here.
          if (event.key !== 'Escape') event.stopPropagation();
          // `?` toggles the shortcut map, as it does from the board (whose own
          // handler never sees the key while focus is in here).
          const inTextEntry = event.target instanceof Element && event.target.closest(TEXT_ENTRY);
          if (event.key === '?' && !inTextEntry) {
            event.preventDefault();
            if (current === 'shortcuts') close();
            else {
              setActive('shortcuts');
              tabRefs.current.get('shortcuts')?.focus();
            }
            return;
          }
          // Tab stays inside the dialog, as in every other board dialog.
          trapDialogTab(event.nativeEvent, dialogRef.current);
        }}
      >
        <header className="idea-settings__head">
          <Settings2Icon size={15} aria-hidden />
          <h2 id={titleId}>Board settings</h2>
          <button
            tabIndex={0}
            type="button"
            className="idea-chrome-icon-btn"
            aria-label="Close board settings"
            onClick={close}
          >
            <XIcon size={15} aria-hidden />
          </button>
        </header>
        <div className="idea-settings__main">
          <nav className="idea-settings__nav" aria-label="Settings sections">
            <label className="idea-settings__search">
              <SearchIcon size={12} aria-hidden />
              <input
                type="search"
                placeholder="Find a setting"
                aria-label="Find a setting"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <div
              className="idea-settings__tabs"
              role="tablist"
              aria-orientation="vertical"
              aria-label="Settings"
              onKeyDown={moveTab}
            >
              {groups.map((group) => (
                <div key={group} className="idea-settings__group" role="presentation">
                  <div className="idea-settings__group-label" role="presentation">
                    {group}
                  </div>
                  {visible
                    .filter((tab) => tab.group === group)
                    .map((tab) => {
                      const Icon = tab.icon;
                      const selected = tab.id === current;
                      return (
                        <button
                          key={tab.id}
                          ref={(node) => {
                            if (node) tabRefs.current.set(tab.id, node);
                            else tabRefs.current.delete(tab.id);
                          }}
                          type="button"
                          role="tab"
                          id={`${titleId}-tab-${tab.id}`}
                          aria-selected={selected}
                          aria-controls={`${titleId}-panel`}
                          tabIndex={selected ? 0 : -1}
                          data-autofocus={selected || undefined}
                          className="idea-settings__tab"
                          onClick={() => setActive(tab.id)}
                        >
                          <Icon size={13} aria-hidden />
                          <span>{tab.label}</span>
                          {tab.hint ? <small>{tab.hint}</small> : null}
                        </button>
                      );
                    })}
                </div>
              ))}
              {!visible.length ? <p className="idea-settings__empty">No match</p> : null}
            </div>
          </nav>
          <section
            className="idea-settings__panel"
            role="tabpanel"
            id={`${titleId}-panel`}
            aria-labelledby={currentTabRendered ? `${titleId}-tab-${current}` : undefined}
            aria-label={currentTabRendered ? undefined : activeTab.label}
          >
            <h3 className="idea-settings__panel-title">
              <activeTab.icon size={15} aria-hidden />
              {activeTab.label}
              {activeTab.hint ? <small>{activeTab.hint}</small> : null}
            </h3>
            <SettingsPanel
              tab={current}
              board={board}
              cardProps={cardProps}
              section={section}
              onSelectCards={onSelectCards}
              onMoveToSection={onMoveToSection}
            />
          </section>
        </div>
      </div>
    </div>
  );
}

function SettingsPanel({
  tab,
  board,
  cardProps,
  section,
  onSelectCards,
  onMoveToSection,
}: {
  tab: BoardSettingsTab;
  board: IdeaBoardApi;
  cardProps?: IdeaNodeBodyProps | null | undefined;
  section?: IdeaSection | null | undefined;
  onSelectCards?: ((ids: string[]) => void) | undefined;
  onMoveToSection?: ((noteId: string, sectionId: string | null) => void) | undefined;
}) {
  if (tab === 'canvas') return <CanvasPanel />;
  if (tab === 'links') return <LinksPanel />;
  if (tab === 'pages') return <PagesPanel board={board} />;
  if (tab === 'shortcuts') return <ShortcutsPanel />;
  if (tab === 'card' && cardProps)
    return <CardPanel props={cardProps} onMoveToSection={onMoveToSection} />;
  if (tab === 'section' && section) return <SectionPanel board={board} section={section} />;
  if (tab.startsWith('kind:'))
    return (
      <KindPanel
        kind={tab.slice(5) as IdeaKind}
        board={board}
        cardProps={cardProps}
        onSelectCards={onSelectCards}
      />
    );
  if (tab.startsWith('tool:')) return <ToolPanel tool={tab.slice(5) as ToolkitToolId} />;
  return null;
}
