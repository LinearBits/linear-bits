/**
 * The board's page tabs, along its foot beside the zoom pill: one tab per
 * page with its card count and who else is on it. Click to switch, double-click
 * (or F2) to rename, right-click for the page menu, "+" for a new page. Cards
 * dragged onto a tab move to that page (the surface handles the drop through
 * `data-page-drop`).
 */
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookOpenTextIcon,
  CopyIcon,
  FilePlus2Icon,
  GitForkIcon,
  MoreHorizontalIcon,
  PanelsTopLeftIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { useChromeDismiss, useChromeFocus } from './IdeaBoardInfoPopover';
import { MenuItem, menuKeyDown } from './IdeaNodeActionMenu';
import { useCanvasPresenceOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { PeerPresence } from '@/surfaces/collaboration/collab/state/collabTypes';
import { BoardCaret } from './BoardCaret';
import { DEFAULT_PAGE_ID, IDEA_PAGE_LIMIT, type IdeaBoardPage } from './ideaBoardPages';
import { SIMILARITY_PAGE } from './problemCanvasFamilyIds';
import { isImeComposing } from '@/lib/utils/keyboard';
import './idea-board-menu.css';
import './idea-board-pages.css';

export interface IdeaBoardPageTabsProps {
  pages: readonly IdeaBoardPage[];
  activePage: string;
  counts: ReadonlyMap<string, number>;
  canEdit: boolean;
  /** Deleting a page takes everything on it: hosts and solo boards only. */
  canDelete: boolean;
  studyCanvas?: boolean;
  /** Page controls after the tabs (the Similarity tab's view switch). */
  trailing?: ReactNode;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, title: string) => void;
  onMove: (id: string, by: -1 | 1) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
}

const MAX_PEER_DOTS = 3;
/** Matches `.idea-menu` min-width, for keeping the page menu on screen. */
const MENU_WIDTH = 196;
const NO_PEERS: ReadonlyMap<string, readonly PeerPresence[]> = new Map<
  string,
  readonly PeerPresence[]
>([]);

/**
 * Teammates by the page their view is on, from presence (the viewport they
 * share carries their page). Same map until someone changes page, so cursor
 * moves do not re-render the tabs' content.
 */
function usePeersByPage(): ReadonlyMap<string, readonly PeerPresence[]> {
  const peers = useCanvasPresenceOptional()?.peers;
  const peersRef = useRef(peers);
  peersRef.current = peers;
  const signature = (peers ?? [])
    .map((peer) => `${peer.id}:${peer.viewport?.page ?? DEFAULT_PAGE_ID}:${peer.color}`)
    .join('|');
  // The signature is the change: a cursor move keeps the same map.
  return useMemo(() => {
    const current = peersRef.current;
    if (!current?.length || !signature) return NO_PEERS;
    const byPage = new Map<string, PeerPresence[]>();
    for (const peer of current) {
      const page = peer.viewport?.page ?? DEFAULT_PAGE_ID;
      const list = byPage.get(page);
      if (list) list.push(peer);
      else byPage.set(page, [peer]);
    }
    return byPage;
  }, [signature]);
}

/** Memoised: with stable callbacks the tabs skip the board's pan and zoom frames. */
export const IdeaBoardPageTabs = memo(function IdeaBoardPageTabs({
  pages,
  activePage,
  counts,
  canEdit,
  canDelete,
  studyCanvas = false,
  trailing,
  onSelect,
  onAdd,
  onRename,
  onMove,
  onDuplicate,
  onRemove,
}: IdeaBoardPageTabsProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const peers = usePeersByPage();
  const listRef = useRef<HTMLDivElement>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [pagesOpen, setPagesOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useChromeDismiss(!!menu, () => setMenu(null), menuRef);
  // Focus moves into the menu when it opens and back to its tab or button after.
  useChromeFocus(!!menu, menuRef);

  // Keep the pin tray beside the zoom pill when study tabs move to the top.
  // Other boards keep their tabs and pin tray together along the foot.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const host = root?.parentElement;
    if (!root || !host || typeof ResizeObserver === 'undefined') return;
    let watched: HTMLElement | null = null;
    const observer = new ResizeObserver(() => place());
    const place = () => {
      const zoom = host.querySelector<HTMLElement>('.idea-chrome-zoom');
      if (zoom !== watched) {
        if (watched) observer.unobserve(watched);
        if (zoom) observer.observe(zoom);
        watched = zoom;
      }
      const left = zoom ? zoom.offsetLeft + zoom.offsetWidth + 4 : 14;
      root.style.setProperty('--idea-pages-left', `${left}px`);
      host.style.setProperty(
        '--idea-pages-right',
        `${studyCanvas ? left - 4 : left + root.offsetWidth}px`,
      );
    };
    place();
    observer.observe(root);
    observer.observe(host);
    return () => {
      observer.disconnect();
      host.style.removeProperty('--idea-pages-right');
    };
  }, [studyCanvas]);

  // Keep the current tab in view when it changes (a new page, a jump).
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-page-id="${CSS.escape(activePage)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activePage, pages.length]);

  // A tab behind the overflow only mounts once its page is the active one:
  // focus follows it there.
  const focusTabRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    const id = focusTabRef.current;
    if (id !== activePage) return;
    focusTabRef.current = null;
    listRef.current?.querySelector<HTMLElement>(`[data-page-id="${CSS.escape(id)}"]`)?.focus();
  }, [activePage]);

  const index = pages.findIndex((page) => page.id === activePage);
  const openMenu = (event: MouseEvent, id: string) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    setMenu({ id, x: rect.left, y: studyCanvas ? rect.bottom : rect.top });
  };

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, page: IdeaBoardPage) => {
    const at = pages.indexOf(page);
    const target =
      event.key === 'ArrowRight'
        ? (at + 1) % pages.length
        : event.key === 'ArrowLeft'
          ? (at - 1 + pages.length) % pages.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? pages.length - 1
              : -1;
    if (target >= 0) {
      event.preventDefault();
      const next = pages[target];
      if (next) {
        const tab = listRef.current?.querySelector<HTMLElement>(
          `[data-page-id="${CSS.escape(next.id)}"]`,
        );
        if (tab) tab.focus();
        else focusTabRef.current = next.id;
        onSelect(next.id);
      }
    } else if (event.key === 'F2' && canEdit) {
      event.preventDefault();
      setRenaming(page.id);
    } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      setMenu({ id: page.id, x: rect.left, y: studyCanvas ? rect.bottom : rect.top });
    }
    // Board shortcuts (N, Delete…) must not fire from the tab strip.
    if (event.key !== 'Escape') event.stopPropagation();
  };

  const menuPage = menu ? pages.find((page) => page.id === menu.id) : undefined;
  const menuIndex = menuPage ? pages.indexOf(menuPage) : -1;
  const pageFace = pages.length > 4 ? 3 : pages.length;
  const visiblePages = pages.filter((page, index) => index < pageFace || page.id === activePage);
  const hiddenPages = pages.filter((page) => !visiblePages.includes(page));
  function pageIcon(page: IdeaBoardPage) {
    if (!studyCanvas) return null;
    const Icon =
      page.id === SIMILARITY_PAGE
        ? GitForkIcon
        : page.id === pages[0]?.id
          ? BookOpenTextIcon
          : PanelsTopLeftIcon;
    return <Icon size={13} className="idea-pages__glyph" aria-hidden />;
  }

  const pick = (fn: () => void) => () => {
    fn();
    setMenu(null);
  };

  return (
    <div
      ref={rootRef}
      className={`idea-pages nodrag${studyCanvas ? ' idea-pages--study' : ''}`}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        ref={listRef}
        className="idea-pages__list"
        role="tablist"
        aria-label="Board pages"
        aria-orientation="horizontal"
      >
        {visiblePages.map((page) => {
          const active = page.id === activePage;
          const here = peers?.get(page.id) ?? [];
          const count = counts.get(page.id) ?? 0;
          if (renaming === page.id)
            return (
              <RenameField
                key={page.id}
                page={page}
                onDone={(title) => {
                  setRenaming(null);
                  if (title !== null && title !== page.title) onRename(page.id, title);
                  requestAnimationFrame(() =>
                    listRef.current
                      ?.querySelector<HTMLElement>(`[data-page-id="${CSS.escape(page.id)}"]`)
                      ?.focus(),
                  );
                }}
              />
            );
          return (
            <button
              key={page.id}
              type="button"
              role="tab"
              className="idea-pages__tab"
              data-page-id={page.id}
              data-page-drop={page.id}
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              title={`${page.title} · ${count === 1 ? '1 card' : `${count} cards`}${
                here.length ? ` · ${here.map((peer) => peer.name).join(', ')}` : ''
              }`}
              onClick={() => onSelect(page.id)}
              onDoubleClick={() => canEdit && setRenaming(page.id)}
              onContextMenu={(event) => openMenu(event, page.id)}
              onKeyDown={(event) => onTabKey(event, page)}
            >
              {pageIcon(page)}
              <span className="idea-pages__title">{page.title}</span>
              {count ? <span className="idea-pages__count">{count}</span> : null}
              {here.length ? (
                <span className="idea-pages__peers" aria-hidden>
                  {here.slice(0, MAX_PEER_DOTS).map((peer) => (
                    <span key={peer.id} style={{ background: peer.color }} />
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {hiddenPages.length ? (
        <span className="idea-pages__more">
          <button
            tabIndex={0}
            type="button"
            className="idea-pages__icon"
            aria-label={`${hiddenPages.length} more pages`}
            aria-expanded={pagesOpen}
            aria-haspopup="menu"
            onClick={() => setPagesOpen((open) => !open)}
          >
            <BoardCaret open={pagesOpen} />
          </button>
          {pagesOpen ? (
            <span className="idea-pages__more-menu" role="menu">
              {hiddenPages.map((page) => (
                <button
                  tabIndex={0}
                  key={page.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelect(page.id);
                    setPagesOpen(false);
                  }}
                >
                  {pageIcon(page)}
                  {page.title}
                </button>
              ))}
            </span>
          ) : null}
        </span>
      ) : null}
      {canEdit ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-pages__icon"
          aria-label="Add page"
          title={pages.length >= IDEA_PAGE_LIMIT ? `Up to ${IDEA_PAGE_LIMIT} pages` : 'Add page'}
          disabled={pages.length >= IDEA_PAGE_LIMIT}
          onClick={onAdd}
        >
          <PlusIcon size={13} />
        </button>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className="idea-pages__icon"
        aria-label={`Page menu for ${pages[index]?.title ?? 'this page'}`}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        title="Page menu"
        onClick={(event) => openMenu(event, activePage)}
      >
        <MoreHorizontalIcon size={13} />
      </button>
      {trailing}

      {menu && menuPage ? (
        <div
          ref={menuRef}
          className="idea-menu idea-pages__menu"
          role="menu"
          aria-label={`${menuPage.title} page`}
          style={{
            left:
              Math.max(8, Math.min(menu.x, window.innerWidth - MENU_WIDTH - 8)) -
              (studyCanvas ? (rootRef.current?.getBoundingClientRect().left ?? 0) : 0),
            ...(studyCanvas
              ? { top: menu.y - (rootRef.current?.getBoundingClientRect().top ?? 0) + 6 }
              : { bottom: window.innerHeight - menu.y + 6 }),
          }}
          onKeyDown={(event) => {
            menuKeyDown(event);
            // The menu's keys are its own, not board shortcuts.
            event.stopPropagation();
          }}
        >
          <div className="idea-menu__heading">{menuPage.title}</div>
          <div className="idea-menu__group" role="group">
            <MenuItem
              icon={<PencilIcon size={14} />}
              label="Rename"
              shortcut="F2"
              disabled={!canEdit}
              onSelect={pick(() => setRenaming(menuPage.id))}
            />
            <MenuItem
              icon={<CopyIcon size={14} />}
              label="Duplicate page"
              disabled={!canEdit || pages.length >= IDEA_PAGE_LIMIT}
              onSelect={pick(() => onDuplicate(menuPage.id))}
            />
            <MenuItem
              icon={<FilePlus2Icon size={14} />}
              label="New page"
              disabled={!canEdit || pages.length >= IDEA_PAGE_LIMIT}
              onSelect={pick(onAdd)}
            />
            <MenuItem
              icon={<ArrowLeftIcon size={14} />}
              label="Move left"
              disabled={!canEdit || menuIndex <= 0}
              onSelect={pick(() => onMove(menuPage.id, -1))}
            />
            <MenuItem
              icon={<ArrowRightIcon size={14} />}
              label="Move right"
              disabled={!canEdit || menuIndex >= pages.length - 1}
              onSelect={pick(() => onMove(menuPage.id, 1))}
            />
          </div>
          <div className="idea-menu__group" role="group">
            {/* One undo step brings the page and its cards back, so no confirm. */}
            <MenuItem
              icon={<Trash2Icon size={14} />}
              label="Delete page"
              danger
              disabled={!canDelete || pages.length <= 1}
              onSelect={pick(() => onRemove(menuPage.id))}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
});

function RenameField({
  page,
  onDone,
}: {
  page: IdeaBoardPage;
  /** The new title, or null when cancelled. */
  onDone: (title: string | null) => void;
}) {
  const [draft, setDraft] = useState(page.title);
  const done = useRef(false);
  const finish = (title: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(title);
  };
  return (
    <input
      className="idea-pages__rename"
      aria-label="Page name"
      value={draft}
      maxLength={40}
      autoFocus
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => finish(draft)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (isImeComposing(event)) return;
        if (event.key === 'Enter') finish(draft);
        else if (event.key === 'Escape') finish(null);
      }}
    />
  );
}
