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
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { countLabel } from '@/lib/utils/plural';
import { draftRawFromPlainText } from '@linearbits/draft-editor/raw';
import {
  ArrowDown,
  ArrowUp,
  Cable,
  CornerDownRight,
  Files,
  Plus,
  Trash2,
  Focus,
  Frame,
  Grid3x3,
  Keyboard,
  Magnet,
  MapIcon,
  MousePointerClick,
  PanelRight,
  Pin,
  PinOff,
  Rows2,
  Rows3,
  Search,
  Settings2,
  SquareDashedMousePointer,
  Tags,
  X,
  type LucideIcon,
} from 'lucide-react';
import { TOOLKIT_CATALOG, type ToolkitToolId } from '../toolkit/toolkitCatalog';
import {
  pinTool,
  requestToolPanel,
  unpinTool,
  useRailAvailable,
  useToolPin,
} from './boardToolRail';
import {
  DEFAULT_BOARD_APPEARANCE,
  useBoardAppearance,
  type BoardAppearance,
  type BoardBackground,
  type BoardDensity,
} from './ideaBoardAppearance';
import type {
  IdeaColor,
  IdeaKind,
  IdeaLinkColor,
  IdeaLinkDash,
  IdeaLinkMarker,
  IdeaNote,
  IdeaSection,
  IdeaShape,
  IdeaStatus,
} from './ideaBoardDocument';
import { IDEA_SECTION_LABEL_LIMIT, IDEA_TITLE_LIMIT } from './ideaBoardDocument';
import { LINK_PATHS, type IdeaLinkPath } from './ideaBoardGeometry';
import { batchBoardWrites } from './ideaBoardPresets';
import {
  BOARD_TIPS,
  formatKeys,
  boardShortcutGroups,
  useChromeDismiss,
  useChromeFocus,
} from './IdeaBoardInfoPopover';
import { IDEA_COLOR_OPTIONS } from './IdeaNodeTopPanel';
import { IDEA_CATALOG } from './ideaNodeCatalog';
import { nodeKind, referenceCodeHidden, settingsKinds } from './ideaNodeKinds';
import { useNodeKindStatus } from './ideaNodeLoader';
import { useBoardViewer } from './ideaBoardViewer';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import { IDEA_SHAPE_OPTIONS, shapeAllowed } from './IdeaNoteShape';
import {
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
  SettingsText,
} from './IdeaSettingsControls';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import './idea-board-chrome.css';
import { trapDialogTab } from './ideaCardBodyKit';
import './idea-board-settings.css';

export type BoardSettingsTab =
  | 'canvas'
  | 'links'
  | 'pages'
  | 'shortcuts'
  | 'card'
  | 'section'
  | `kind:${IdeaKind}`
  | `tool:${ToolkitToolId}`;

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

interface TabEntry {
  id: BoardSettingsTab;
  label: string;
  icon: LucideIcon;
  group: string;
  hint?: string | undefined;
}

const stop = (event: SyntheticEvent) => event.stopPropagation();
/** Where `?` is a character, not the shortcut-map key. */
const TEXT_ENTRY = 'input, textarea, select, [contenteditable="true"]';

const BACKGROUNDS: { value: BoardBackground; label: string }[] = [
  { value: 'dots', label: 'Dots' },
  { value: 'grid', label: 'Grid' },
  { value: 'lines', label: 'Lines' },
  { value: 'space', label: 'Space' },
  { value: 'none', label: 'Plain' },
];
const DENSITIES: { value: BoardDensity; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'comfortable', label: 'Comfortable', hint: 'Full cards', icon: Rows2 },
  { value: 'compact', label: 'Compact', hint: 'Header and a short body', icon: Rows3 },
  { value: 'mini', label: 'Mini', hint: 'Icon tile and label', icon: Grid3x3 },
];
type Toggle = keyof Pick<BoardAppearance, 'snap' | 'minimap' | 'edgeLabels' | 'focusLinks'>;
const TOGGLES: { key: Toggle; label: string; hint: string; icon: LucideIcon }[] = [
  { key: 'snap', label: 'Snap to grid', hint: 'Moves and resizes land on the grid', icon: Magnet },
  { key: 'minimap', label: 'Minimap', hint: 'Overview in the corner', icon: MapIcon },
  { key: 'edgeLabels', label: 'Link labels', hint: 'Names and weight badges on links', icon: Tags },
  {
    key: 'focusLinks',
    label: 'Focus links',
    hint: 'Dim cards not linked to the selection',
    icon: Focus,
  },
];
const PATH_LABEL: Record<IdeaLinkPath, string> = {
  bezier: 'Curved',
  smoothstep: 'Rounded',
  step: 'Elbow',
  straight: 'Straight',
};
const LINK_COLORS: { value: IdeaLinkColor; label: string; hex: string }[] = [
  { value: 'accent', label: 'Accent', hex: 'var(--accent)' },
  { value: 'ink', label: 'Ink', hex: 'var(--text-2)' },
  ...IDEA_COLOR_OPTIONS.map((option) => ({
    value: option.id,
    label: option.label,
    hex: option.hex,
  })),
];
const DASHES: { value: IdeaLinkDash; label: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
];
const MARKERS: { value: IdeaLinkMarker; label: string }[] = [
  { value: 'end', label: 'One arrow' },
  { value: 'both', label: 'Both ends' },
  { value: 'none', label: 'No arrows' },
];
const STATUSES: { value: IdeaStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'working', label: 'Working' },
  { value: 'done', label: 'Done' },
];
const EDIT_HINT = {
  inline: 'Double-click or Enter edits it in place.',
  none: 'The card handles its own clicks.',
} as const;

/** The catalog's one-line description for a kind (its first entry that makes one). */
function kindDescription(kind: IdeaKind): string {
  return (
    IDEA_CATALOG.find((item) => item.action.type === 'note' && item.action.preset.kind === kind)
      ?.description ?? ''
  );
}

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
      { id: 'canvas', label: 'Canvas', icon: Grid3x3, group: 'Board' },
      { id: 'links', label: 'Connections', icon: Cable, group: 'Board' },
      { id: 'pages', label: 'Pages', icon: Files, group: 'Board' },
      { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard, group: 'Board' },
    ];
    if (cardProps)
      list.push({
        id: 'card',
        label: cardProps.note.title || 'Untitled card',
        hint: nodeKind(cardProps.note.kind).label,
        icon: MousePointerClick,
        group: 'Selection',
      });
    if (section)
      list.push({
        id: 'section',
        label: section.title || 'Untitled section',
        hint: 'Section',
        icon: Frame,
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
          if (event.key === '?' && !(event.target as Element).closest(TEXT_ENTRY)) {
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
          <Settings2 size={15} aria-hidden />
          <h2 id={titleId}>Board settings</h2>
          <button
            type="button"
            className="idea-chrome-icon-btn"
            aria-label="Close board settings"
            onClick={close}
          >
            <X size={15} aria-hidden />
          </button>
        </header>
        <div className="idea-settings__main">
          <nav className="idea-settings__nav" aria-label="Settings sections">
            <label className="idea-settings__search">
              <Search size={12} aria-hidden />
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
            aria-labelledby={`${titleId}-tab-${current}`}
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

// ---- small controls ---------------------------------------------------------

function ColorSwatches({
  label,
  value,
  disabled,
  onChange,
  allowDefault,
}: {
  label: string;
  value: IdeaColor | undefined;
  disabled?: boolean | undefined;
  onChange: (color: IdeaColor | undefined) => void;
  /** Offer "Catalog default" (clears the override). */
  allowDefault?: boolean | undefined;
}) {
  return (
    <div className="idea-settings__swatches" role="group" aria-label={label}>
      {allowDefault ? (
        <button
          type="button"
          className="idea-settings__swatch idea-settings__swatch--auto"
          aria-pressed={!value}
          aria-label={`${label}: catalog default`}
          title="Catalog default"
          disabled={disabled}
          onClick={() => onChange(undefined)}
        >
          A
        </button>
      ) : null}
      {IDEA_COLOR_OPTIONS.map((option) => (
        <button
          key={option.id}
          type="button"
          className="idea-settings__swatch"
          aria-pressed={value === option.id}
          aria-label={`${label}: ${option.label}`}
          title={option.label}
          style={{ backgroundColor: option.hex }}
          disabled={disabled}
          onClick={() => onChange(option.id)}
        />
      ))}
    </div>
  );
}

// ---- board tabs --------------------------------------------------------------

function CanvasPanel() {
  const [appearance, setAppearance] = useBoardAppearance();
  const isDefault =
    appearance.background === DEFAULT_BOARD_APPEARANCE.background &&
    appearance.density === DEFAULT_BOARD_APPEARANCE.density &&
    TOGGLES.every(({ key }) => appearance[key] === DEFAULT_BOARD_APPEARANCE[key]);
  return (
    <>
      <p className="idea-settings__lead">Only you see these; everyone else keeps their own view.</p>
      <SettingsRow
        label="Background"
        hint={
          appearance.background === 'space'
            ? 'Stars drift with the camera and lean away from your pointer'
            : undefined
        }
      >
        <SettingsSegmented
          label="Background"
          value={appearance.background}
          options={BACKGROUNDS}
          onChange={(background) => setAppearance({ background })}
        />
      </SettingsRow>
      <SettingsRow
        label="Card density"
        hint={DENSITIES.find((option) => option.value === appearance.density)?.hint}
      >
        <SettingsSegmented
          label="Card density"
          value={appearance.density}
          options={DENSITIES}
          onChange={(density) => setAppearance({ density })}
        />
      </SettingsRow>
      {TOGGLES.map(({ key, label, hint }) => (
        <SettingsRow key={key} label={label} hint={hint}>
          <SettingsSwitch
            label={label}
            checked={appearance[key]}
            onChange={(checked) => setAppearance({ [key]: checked })}
          />
        </SettingsRow>
      ))}
      <div className="idea-settings__foot">
        <button
          type="button"
          className="idea-chrome-link-btn"
          disabled={isDefault}
          onClick={() =>
            setAppearance({
              background: DEFAULT_BOARD_APPEARANCE.background,
              density: DEFAULT_BOARD_APPEARANCE.density,
              snap: DEFAULT_BOARD_APPEARANCE.snap,
              minimap: DEFAULT_BOARD_APPEARANCE.minimap,
              edgeLabels: DEFAULT_BOARD_APPEARANCE.edgeLabels,
              focusLinks: DEFAULT_BOARD_APPEARANCE.focusLinks,
            })
          }
        >
          Reset canvas to defaults
        </button>
      </div>
    </>
  );
}

function LinksPanel() {
  const [appearance, setAppearance] = useBoardAppearance();
  const defaults = appearance.linkDefaults;
  const set = (patch: Partial<typeof defaults>) =>
    setAppearance({ linkDefaults: { ...defaults, ...patch } });
  return (
    <>
      <p className="idea-settings__lead">
        How new connections look. Styling a link on the board updates these too.
      </p>
      <SettingsRow label="Path">
        <SettingsSegmented
          label="Path"
          value={defaults.path ?? 'bezier'}
          options={LINK_PATHS.map((path) => ({ value: path, label: PATH_LABEL[path] }))}
          onChange={(path) => set({ path })}
        />
      </SettingsRow>
      <SettingsRow label="Color">
        <div className="idea-settings__swatches" role="group" aria-label="Link color">
          {LINK_COLORS.map((option) => (
            <button
              key={option.value}
              type="button"
              className="idea-settings__swatch"
              aria-pressed={(defaults.color ?? 'accent') === option.value}
              aria-label={`Link color: ${option.label}`}
              title={option.label}
              style={{ background: option.hex }}
              onClick={() => set({ color: option.value })}
            />
          ))}
        </div>
      </SettingsRow>
      <SettingsRow label="Line">
        <SettingsSegmented
          label="Line"
          value={defaults.dash ?? 'solid'}
          options={DASHES}
          onChange={(dash) => set({ dash })}
        />
      </SettingsRow>
      <SettingsRow label="Arrows">
        <SettingsSegmented
          label="Arrows"
          value={defaults.marker ?? 'end'}
          options={MARKERS}
          onChange={(marker) => set({ marker })}
        />
      </SettingsRow>
      <SettingsRow label="Flow animation" hint="Moving dashes show direction">
        <SettingsSwitch
          label="Flow animation"
          checked={!!defaults.animated}
          onChange={(animated) => set({ animated })}
        />
      </SettingsRow>
      <div className="idea-settings__foot">
        <button
          type="button"
          className="idea-chrome-link-btn"
          disabled={!Object.keys(defaults).length}
          onClick={() => setAppearance({ linkDefaults: {} })}
        >
          Reset connections to defaults
        </button>
      </div>
    </>
  );
}

function PagesPanel({ board }: { board: IdeaBoardApi }) {
  const canEdit = board.canEdit;
  const last = board.pages.length - 1;
  return (
    <>
      <p className="idea-settings__lead">
        Each page is its own canvas in this board; everyone sees the same pages. Drag cards onto a
        page tab to move them, {formatKeys('⌥[')} and {formatKeys('⌥]')} step between pages.
      </p>
      <ol className="idea-settings__pages">
        {board.pages.map((page, index) => {
          const count = board.pageCounts.get(page.id) ?? 0;
          const current = page.id === board.activePage;
          return (
            <li key={page.id} data-current={current || undefined}>
              <SettingsText
                label={`Name of page ${index + 1}`}
                value={page.title}
                disabled={!canEdit}
                maxLength={40}
                onCommit={(title) => {
                  board.checkpoint();
                  board.renamePage(page.id, title);
                }}
              />
              <span className="idea-settings__value">
                {count === 1 ? '1 card' : `${count} cards`}
              </span>
              <button
                type="button"
                className="idea-settings__icon-btn"
                aria-label={`Go to ${page.title}`}
                title={current ? 'On screen' : 'Go to page'}
                disabled={current}
                onClick={() => board.setActivePage(page.id)}
              >
                <CornerDownRight size={12} aria-hidden />
              </button>
              <button
                type="button"
                className="idea-settings__icon-btn"
                aria-label={`Move ${page.title} up`}
                disabled={!canEdit || index === 0}
                onClick={() => {
                  board.checkpoint();
                  board.movePage(page.id, -1);
                }}
              >
                <ArrowUp size={12} aria-hidden />
              </button>
              <button
                type="button"
                className="idea-settings__icon-btn"
                aria-label={`Move ${page.title} down`}
                disabled={!canEdit || index === last}
                onClick={() => {
                  board.checkpoint();
                  board.movePage(page.id, 1);
                }}
              >
                <ArrowDown size={12} aria-hidden />
              </button>
              <button
                type="button"
                className="idea-settings__icon-btn"
                data-danger
                aria-label={`Delete ${page.title}`}
                disabled={!board.canDeletePages || board.pages.length <= 1}
                onClick={() => {
                  const body = `Delete "${page.title}"${count ? ` and its ${count === 1 ? 'card' : `${count} cards`}` : ' and everything on it'}? Undo brings it back.`;
                  void requestConfirm({
                    title: 'Delete page?',
                    body,
                    confirmLabel: 'Delete page',
                  }).then((ok) => {
                    if (ok) {
                      board.checkpoint();
                      board.removePage(page.id);
                    }
                  });
                }}
              >
                <Trash2 size={12} aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="idea-settings__foot">
        <button
          type="button"
          className="idea-settings__btn"
          disabled={!canEdit}
          onClick={() => {
            board.checkpoint();
            board.addPage();
          }}
        >
          <Plus size={12} aria-hidden />
          Add page
        </button>
      </div>
    </>
  );
}

function ShortcutsPanel() {
  return (
    <div className="idea-chrome-keys idea-settings__keys">
      {boardShortcutGroups().map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h4>{group.title}</h4>
          <ul>
            {group.items.map((item) => (
              <li key={item.label}>
                <span>{item.label}</span>
                <span className="idea-chrome-keys__combos">
                  {item.keys.map((combo) => (
                    <span key={combo.join('+')} className="idea-chrome-keys__combo">
                      {combo.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="idea-chrome-tips" aria-label="How the board works">
        <h4>How the board works</h4>
        <ul>
          {BOARD_TIPS.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

// ---- selection tabs ----------------------------------------------------------

/** Kinds whose content is the card's text, so one turns into another without loss. */
const TEXT_KINDS: readonly IdeaKind[] = ['idea', 'question', 'decision', 'code'];

function CardPanel({
  props,
  onMoveToSection,
}: {
  props: IdeaNodeBodyProps;
  onMoveToSection?: ((noteId: string, sectionId: string | null) => void) | undefined;
}) {
  const { note, board } = props;
  // The kind's own options arrive with its module.
  useNodeKindStatus(note.kind);
  const module = nodeKind(note.kind);
  const canEdit = board.canEdit;
  const viewer = useBoardViewer();
  // A guest cannot retype a code card the interviewer locked (or the room's code),
  // and nobody retypes a reference solution they may not read (its code would show).
  const codeLocked =
    referenceCodeHidden(note) ||
    (note.kind === 'code' &&
      viewer.role === 'guest' &&
      (note.meta.locked === true || !viewer.policy.codeEditable));
  const Settings = module.Settings;
  const update = (patch: Parameters<IdeaBoardApi['updateNote']>[1]) => {
    board.checkpoint();
    board.updateNote(note.id, patch);
  };
  return (
    <>
      {!canEdit ? (
        <p className="idea-settings__lead">View only: you can read these settings.</p>
      ) : null}
      {TEXT_KINDS.includes(note.kind) ? (
        <SettingsRow label="Type" hint="Text cards and code switch type and keep their text">
          <SettingsSelect
            label="Card type"
            value={note.kind}
            options={TEXT_KINDS.map((kind) => ({ value: kind, label: nodeKind(kind).label }))}
            disabled={!canEdit || codeLocked}
            onChange={(kind) => {
              board.checkpoint();
              // Code edits the plain text; text cards read their rich text
              // first, so leaving code rebuilds it from what the code holds.
              if (note.kind === 'code' && kind !== 'code')
                board.updateNoteRich(note.id, draftRawFromPlainText(note.body));
              board.updateNote(note.id, { kind });
            }}
          />
        </SettingsRow>
      ) : null}
      <SettingsRow label="Title">
        <SettingsText
          label="Card title"
          value={note.title}
          disabled={!canEdit}
          maxLength={IDEA_TITLE_LIMIT}
          placeholder="Untitled"
          onCommit={(title) => update({ title })}
        />
      </SettingsRow>
      <SettingsRow label="Color">
        <ColorSwatches
          label="Card color"
          value={note.color}
          disabled={!canEdit}
          onChange={(color) => color && update({ color })}
        />
      </SettingsRow>
      {shapeAllowed(note.kind) ? (
        <SettingsRow label="Shape">
          <SettingsSelect
            label="Card shape"
            value={note.shape}
            options={IDEA_SHAPE_OPTIONS}
            disabled={!canEdit}
            onChange={(shape: IdeaShape) => update({ shape })}
          />
        </SettingsRow>
      ) : null}
      <SettingsRow label="Status">
        <SettingsSegmented
          label="Status"
          value={note.status}
          options={STATUSES}
          disabled={!canEdit}
          onChange={(status) => update({ status })}
        />
      </SettingsRow>
      <SettingsRow label="Focus" hint="Starred cards stand out and lead the outline">
        <SettingsSwitch
          label="Focus"
          checked={note.priority}
          disabled={!canEdit}
          onChange={(priority) => update({ priority })}
        />
      </SettingsRow>
      <SettingsRow label="Owner">
        <SettingsText
          label="Owner"
          value={note.assignee}
          disabled={!canEdit}
          maxLength={60}
          placeholder="Nobody"
          onCommit={(assignee) => update({ assignee: assignee.trim() })}
        />
      </SettingsRow>
      {onMoveToSection ? (
        <SettingsRow label="Section">
          <SettingsSelect
            label="Section"
            value={note.sectionId ?? ''}
            options={[
              { value: '', label: board.sections.length ? 'No section' : 'No sections yet' },
              ...board.sections.map((item) => ({
                value: item.id,
                label: item.title || 'Untitled section',
              })),
            ]}
            disabled={!canEdit || (!board.sections.length && !note.sectionId)}
            onChange={(sectionId) => onMoveToSection(note.id, sectionId || null)}
          />
        </SettingsRow>
      ) : null}
      <SettingsRow label="Tags" hint="Comma separated">
        <SettingsText
          label="Tags"
          value={note.tags.join(', ')}
          disabled={!canEdit}
          maxLength={240}
          placeholder="None"
          onCommit={(text) =>
            update({
              tags: [
                ...new Set(
                  text
                    .split(',')
                    .map((tag) => tag.trim().replace(/^#/, ''))
                    .filter(Boolean),
                ),
              ].slice(0, 12),
            })
          }
        />
      </SettingsRow>
      {Settings ? (
        <div className="idea-settings__kind" role="group" aria-label={`${module.label} options`}>
          <div className="idea-settings__subhead">{module.label} options</div>
          <Settings {...props} />
        </div>
      ) : null}
      <p className="idea-settings__lead">
        Added by {note.author || 'a teammate'}
        {note.votes.length ? ` · ${countLabel(note.votes.length, 'vote')}` : ''}.{' '}
        {board.isSolo
          ? 'Changes save on this device.'
          : note.visibility === 'private'
            ? 'Only you see this card.'
            : note.visibility
              ? 'Only the host sees this card.'
              : 'Changes save for everyone on this board.'}
      </p>
    </>
  );
}

function SectionPanel({ board, section }: { board: IdeaBoardApi; section: IdeaSection }) {
  const canEdit = board.canEdit;
  const members = board.notes.filter((note) => note.sectionId === section.id).length;
  const update = (patch: Parameters<IdeaBoardApi['updateSection']>[1]) => {
    board.checkpoint();
    board.updateSection(section.id, patch);
  };
  return (
    <>
      <p className="idea-settings__lead">
        {members === 1 ? '1 card' : `${members} cards`} in this section.
      </p>
      <SettingsRow label="Title">
        <SettingsText
          label="Section title"
          value={section.title}
          disabled={!canEdit}
          maxLength={IDEA_TITLE_LIMIT}
          placeholder="Untitled section"
          onCommit={(title) => update({ title })}
        />
      </SettingsRow>
      <SettingsRow label="Phase tag" hint="Short label on the frame">
        <SettingsText
          label="Phase tag"
          value={section.label}
          disabled={!canEdit}
          maxLength={IDEA_SECTION_LABEL_LIMIT}
          placeholder="None"
          onCommit={(label) => update({ label })}
        />
      </SettingsRow>
      <SettingsRow label="Description">
        <SettingsText
          label="Section description"
          value={section.description}
          disabled={!canEdit}
          maxLength={280}
          placeholder="None"
          onCommit={(description) => update({ description })}
        />
      </SettingsRow>
      <SettingsRow label="Color">
        <ColorSwatches
          label="Section color"
          value={section.color}
          disabled={!canEdit}
          onChange={(color) => color && update({ color })}
        />
      </SettingsRow>
      <SettingsRow label="Collapsed" hint="Fold to the header; links attach to the frame">
        <SettingsSwitch
          label="Collapsed"
          checked={section.collapsed}
          disabled={!canEdit}
          onChange={(collapsed) => update({ collapsed })}
        />
      </SettingsRow>
      <SettingsRow label="Stacked" hint="Fan the cards into a deck">
        <SettingsSwitch
          label="Stacked"
          checked={!!section.stacked}
          disabled={!canEdit}
          onChange={(stacked) => update({ stacked })}
        />
      </SettingsRow>
    </>
  );
}

// ---- kinds and tools -----------------------------------------------------------

function KindPanel({
  kind,
  board,
  cardProps,
  onSelectCards,
}: {
  kind: IdeaKind;
  board: IdeaBoardApi;
  cardProps?: IdeaNodeBodyProps | null | undefined;
  onSelectCards?: ((ids: string[]) => void) | undefined;
}) {
  useNodeKindStatus(kind);
  const module = nodeKind(kind);
  const [appearance, setAppearance] = useBoardAppearance();
  // `board.notes` is the page on screen: say so once the board has pages.
  const ofKind = board.notes.filter((note: IdeaNote) => note.kind === kind);
  const scope = (board.pages?.length ?? 0) > 1 ? 'page' : 'board';
  const description = kindDescription(kind);
  const setColor = (color: IdeaColor | undefined) => {
    const next = { ...appearance.kindColors };
    if (color) next[kind] = color;
    else delete next[kind];
    setAppearance({ kindColors: next });
  };
  const recolor = (color: IdeaColor) => {
    if (!ofKind.length) return;
    board.checkpoint();
    batchBoardWrites(board, () => {
      for (const note of ofKind) if (note.color !== color) board.updateNote(note.id, { color });
    });
  };
  const Settings = module.Settings;
  return (
    <>
      {description ? <p className="idea-settings__lead">{description}</p> : null}
      <SettingsRow label="New cards start" hint="Your default color for this kind">
        <ColorSwatches
          label={`${module.label} default color`}
          value={appearance.kindColors[kind]}
          allowDefault
          onChange={setColor}
        />
      </SettingsRow>
      <SettingsRow label="Default size">
        <span className="idea-settings__value">
          {module.size.width} × {module.size.height}
          {` (min ${module.minSize.width} × ${module.minSize.height})`}
        </span>
      </SettingsRow>
      <SettingsRow label="Editing">
        <span className="idea-settings__value">{EDIT_HINT[module.edit]}</span>
      </SettingsRow>
      <SettingsRow
        label={`On this ${scope}`}
        hint={ofKind.length === 1 ? '1 card' : `${ofKind.length} cards`}
      >
        <div className="idea-settings__inline">
          <button
            type="button"
            className="idea-settings__btn"
            disabled={!ofKind.length || !onSelectCards}
            onClick={() => onSelectCards?.(ofKind.map((note) => note.id))}
          >
            <SquareDashedMousePointer size={12} aria-hidden />
            Select all
          </button>
        </div>
      </SettingsRow>
      <SettingsRow label="Recolor all" hint={`Every card of this kind on this ${scope}`}>
        <ColorSwatches
          label={`Recolor every ${module.label.toLowerCase()}`}
          value={undefined}
          disabled={!board.canEdit || !ofKind.length}
          onChange={(color) => color && recolor(color)}
        />
      </SettingsRow>
      {Settings && cardProps?.note.kind === kind ? (
        <div className="idea-settings__kind" role="group" aria-label={`${module.label} options`}>
          <div className="idea-settings__subhead">
            Selected card: {cardProps.note.title || 'Untitled'}
          </div>
          <Settings {...cardProps} />
        </div>
      ) : null}
    </>
  );
}

function ToolPanel({ tool }: { tool: ToolkitToolId }) {
  const config = TOOLKIT_CATALOG.find((entry) => entry.id === tool)!;
  // The same pin state the rail shows: mine, or the host's for everyone.
  const { pinned, personal, forEveryone } = useToolPin(tool);
  const railAvailable = useRailAvailable();
  const sharing =
    config.shared === 'everyone'
      ? 'Everyone in the room uses it together.'
      : config.shared === 'facilitator'
        ? 'The facilitator runs it; others follow.'
        : 'Private to you; never shared.';
  return (
    <>
      <p className="idea-settings__lead">{config.description}</p>
      <SettingsRow label="Who uses it">
        <span className="idea-settings__value">{sharing}</span>
      </SettingsRow>
      {railAvailable ? (
        <>
          <SettingsRow
            label="Pinned to my rail"
            hint={
              forEveryone && !personal
                ? 'The host pinned it for everyone'
                : "A button on the board's right edge"
            }
          >
            <SettingsSwitch
              label="Pinned to my rail"
              checked={pinned}
              disabled={forEveryone && !personal}
              onChange={(next) => (next ? pinTool(tool) : unpinTool(tool))}
            />
          </SettingsRow>
          <div className="idea-settings__foot">
            <button
              type="button"
              className="idea-settings__btn"
              onClick={() => requestToolPanel(tool)}
            >
              <PanelRight size={12} aria-hidden />
              Open panel
            </button>
            {forEveryone && !personal ? null : (
              <button
                type="button"
                className="idea-settings__btn"
                onClick={() => (pinned ? unpinTool(tool) : requestToolPanel(tool, { pin: true }))}
              >
                {pinned ? <PinOff size={12} aria-hidden /> : <Pin size={12} aria-hidden />}
                {pinned ? 'Unpin' : 'Pin and open'}
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="idea-settings__lead">The tool rail is not shown on this board.</p>
      )}
    </>
  );
}
