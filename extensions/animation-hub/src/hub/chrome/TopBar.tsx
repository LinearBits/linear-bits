import {
  LayoutTemplateIcon,
  KeyRoundIcon,
  MoreHorizontalIcon,
  MoonIcon,
  PanelLeftIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SaveIcon,
  SearchIcon,
  SunIcon,
  UploadCloudIcon,
  XIcon,
} from 'lucide-react';
import { useState, type RefObject } from 'react';
import { useHub } from '../model/HubProvider';
import { useDock } from '../dock/DockProvider';
import { useClosedPanels } from '../dock/useClosedPanels';
import { useResetLayout } from '../dock/useResetLayout';
import { SLOT_LABELS, type SlotId } from '../dock/dockTypes';
import { Button, FOCUS_RING, IconButton, Kbd } from '../ui/primitives';
import { Menu, MenuItem, MenuLabel, MenuRadio, MenuSep, MenuToggle } from '../ui/Menu';
import { DENSITIES, DENSITY_LABELS, useHubDensity } from '../ui/density';
import { cn } from '../ui/cn';
import type { ThemeName } from '../model/useTheme';

const SIDE_SLOTS: readonly SlotId[] = ['right', 'bottom'];

function BrandMark() {
  return (
    <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent sm:size-8">
      <svg
        viewBox="0 0 24 24"
        width={18}
        height={18}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M3 12 Q7 4 11 12 T19 12" />
        <circle cx="21" cy="12" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

export function TopBar({
  searchRef,
  onOpenPalette,
  onToggleSidebar,
  mobileSidebarOpen,
  theme,
  onToggleTheme,
  inHostHeader = false,
}: {
  searchRef: RefObject<HTMLInputElement | null>;
  onOpenPalette: () => void;
  onToggleSidebar: () => void;
  mobileSidebarOpen: boolean;
  theme: ThemeName;
  onToggleTheme: () => void;
  /** In the host's header, which already names the Hub: no brand, no bar of its own. */
  inHostHeader?: boolean;
}) {
  const {
    filters,
    setQuery,
    reload,
    loading,
    save,
    saving,
    dirty,
    selectedId,
    publish,
    building,
    serverStatus,
    connectAuthoring,
  } = useHub();
  const { dock, dispatch } = useDock();
  const addable = useClosedPanels();
  const [density, setDensity] = useHubDensity();
  const resetLayout = useResetLayout();
  const [connecting, setConnecting] = useState(false);
  const dockedSlots = SIDE_SLOTS.filter((slot) => dock.slots[slot].panels.length > 0);
  const online = serverStatus === 'online';
  const canSave = !!selectedId && dirty && online;
  const canRebuild = !building && online;

  const Bar = inHostHeader ? 'div' : 'header';

  const connect = async () => {
    if (connecting) return;
    setConnecting(true);
    try {
      await connectAuthoring();
    } finally {
      setConnecting(false);
    }
  };

  return (
    <Bar
      className={cn(
        'flex shrink-0 items-center gap-1 sm:gap-2 [&_button]:min-h-[var(--studio-control-h,2rem)] [&_button]:min-w-[var(--studio-control-h,2rem)]',
        inHostHeader
          ? 'min-h-[var(--studio-toolbar-h,2.375rem)]'
          : 'min-h-[var(--studio-header-h,2.75rem)] flex-wrap border-b border-edge bg-[var(--studio-rail,var(--surface))] px-3 py-1 sm:flex-nowrap sm:py-0',
      )}
    >
      {/* brand + sidebar toggle */}
      <div className="order-1 flex items-center gap-2">
        <IconButton
          icon={PanelLeftIcon}
          label={mobileSidebarOpen ? 'Close filters' : 'Open filters'}
          active={mobileSidebarOpen}
          aria-pressed={undefined}
          aria-haspopup="dialog"
          aria-expanded={mobileSidebarOpen}
          className="sm:hidden"
          onClick={onToggleSidebar}
        />
        <IconButton
          icon={PanelLeftIcon}
          label="Toggle sidebar (⌘B)"
          active={!dock.sidebarCollapsed}
          aria-keyshortcuts="Meta+B Control+B"
          className="hidden sm:inline-flex"
          onClick={onToggleSidebar}
        />
        {inHostHeader ? null : (
          <>
            <BrandMark />
            <div className="leading-none">
              <div className="text-sm font-semibold tracking-tight text-ink">Animation Hub</div>
              <div className="hidden text-[12px] text-ink3 sm:block">Linear Animations studio</div>
            </div>
          </>
        )}
      </div>

      {/* search */}
      <div
        className={cn(
          'flex min-w-0 items-center sm:mx-auto sm:max-w-xl',
          inHostHeader ? 'order-2 flex-1' : 'order-3 w-full sm:order-2 sm:flex-1',
        )}
      >
        <div className="group relative flex w-full items-center gap-1">
          <SearchIcon
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3"
            aria-hidden
          />
          <input
            ref={searchRef}
            type="search"
            value={filters.query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && filters.query) {
                e.preventDefault();
                setQuery('');
              }
            }}
            aria-label="Search animations"
            aria-keyshortcuts="/"
            autoComplete="off"
            spellCheck={false}
            placeholder="Filter animations…"
            className="h-[var(--studio-control-h,2rem)] min-w-0 flex-1 rounded-md border border-edge bg-bg ps-9 pe-2 text-sm text-ink outline-none transition-colors placeholder:text-ink3 focus:border-accent/60 focus:ring-2 focus:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
          />
          <div className="flex shrink-0 items-center gap-1 empty:hidden">
            {filters.query ? (
              <IconButton icon={XIcon} label="Clear search" size="xs" onClick={() => setQuery('')} />
            ) : (
              <span className="hidden sm:inline-flex" title="Press / to search" aria-hidden>
                <Kbd>/</Kbd>
              </span>
            )}
            <button tabIndex={0}
              type="button"
              onClick={onOpenPalette}
              title="Command palette"
              aria-label="Open command palette"
              aria-keyshortcuts="Meta+K Control+K"
              className={cn(
                'hidden items-center justify-center gap-0.5 rounded sm:flex',
                FOCUS_RING,
              )}
            >
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </button>
          </div>
        </div>
      </div>

      {/* actions */}
      <div
        className={cn(
          'ms-auto flex shrink-0 items-center gap-1 sm:ms-0',
          inHostHeader ? 'order-3' : 'order-2 sm:order-3',
        )}
      >
        <IconButton
          icon={RefreshCwIcon}
          label="Reload catalog"
          onClick={() => void reload()}
          aria-busy={loading}
          className={cn(
            'hidden lg:inline-flex',
            loading && 'animate-spin motion-reduce:animate-none',
          )}
        />
        {!online && (
          <Button
            size="sm"
            variant="outline"
            icon={KeyRoundIcon}
            className="hidden lg:inline-flex"
            onClick={() => void connect()}
            loading={connecting}
          >
            Connect authoring
          </Button>
        )}
        <Button
          size="sm"
          variant={dirty ? 'primary' : 'outline'}
          icon={SaveIcon}
          className="hidden lg:inline-flex"
          onClick={() => void save()}
          loading={saving}
          disabled={!canSave}
          aria-keyshortcuts="Meta+S Control+S"
        >
          Save
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon={UploadCloudIcon}
          className="hidden lg:inline-flex"
          onClick={() => void publish()}
          loading={building}
          disabled={!online}
          title="Rebuild the animation catalog so new and renamed animations appear"
        >
          Rebuild
        </Button>

        <div className="lg:hidden">
          <Menu icon={MoreHorizontalIcon} label="Authoring actions" align="end">
            <MenuItem icon={RefreshCwIcon} disabled={loading} onClick={() => void reload()}>
              Reload catalog
            </MenuItem>
            <MenuItem icon={theme === 'dark' ? SunIcon : MoonIcon} onClick={onToggleTheme}>
              Toggle theme
            </MenuItem>
            <MenuSep />
            <MenuLabel>Authoring</MenuLabel>
            {!online && (
              <MenuItem icon={KeyRoundIcon} disabled={connecting} onClick={() => void connect()}>
                Connect authoring
              </MenuItem>
            )}
            <MenuItem icon={SaveIcon} disabled={!canSave || saving} onClick={() => void save()}>
              Save
            </MenuItem>
            <MenuItem icon={UploadCloudIcon} disabled={!canRebuild} onClick={() => void publish()}>
              Rebuild catalog
            </MenuItem>
          </Menu>
        </div>

        <Menu icon={LayoutTemplateIcon} label="Layout" align="end" width={232}>
          {dockedSlots.length > 0 && (
            <>
              <MenuLabel>Layout</MenuLabel>
              {dockedSlots.map((slot) => (
                <MenuToggle
                  key={slot}
                  checked={!dock.slots[slot].collapsed}
                  onChange={() => dispatch({ type: 'toggleCollapse', slot })}
                >
                  Show {SLOT_LABELS[slot].toLowerCase()}
                </MenuToggle>
              ))}
              <MenuSep />
            </>
          )}
          <MenuLabel>Density</MenuLabel>
          {DENSITIES.map((option) => (
            <MenuRadio
              key={option}
              checked={density === option}
              onSelect={() => setDensity(option)}
            >
              {DENSITY_LABELS[option]}
            </MenuRadio>
          ))}
          <MenuSep />
          <MenuItem icon={RotateCcwIcon} onClick={resetLayout}>
            Reset layout
          </MenuItem>
          {addable.length > 0 && (
            <>
              <MenuSep />
              <MenuLabel>Add panel</MenuLabel>
              {addable.map((p) => (
                <MenuItem
                  key={p.id}
                  icon={p.icon}
                  onClick={() => dispatch({ type: 'openPanel', panel: p.id, to: 'main' })}
                >
                  {p.title}
                </MenuItem>
              ))}
            </>
          )}
        </Menu>

        <IconButton
          icon={theme === 'dark' ? SunIcon : MoonIcon}
          label="Toggle theme"
          className="hidden lg:inline-flex"
          onClick={onToggleTheme}
        />
      </div>
    </Bar>
  );
}
