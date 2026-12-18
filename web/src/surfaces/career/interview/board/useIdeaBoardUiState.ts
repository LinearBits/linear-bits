import { useCallback, useEffect, useRef, useState } from 'react';
import { usePeerSelectionsOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { useViewportBelow } from '../console/panels/prep/PrepLinearFallback';
import type { IdeaMenuTarget } from './IdeaBoardContextMenu';
import type { IdeaInteractionMode } from './IdeaBoardFloatingToolbar';
import type { IdeaLibraryTab } from './IdeaBoardLibrary';
import type { BoardSettingsTab } from './IdeaBoardSettingsDialog';
import type { IdeaRadialCategory } from './IdeaRadialMenu';
import { useBoardAppearance } from './ideaBoardAppearance';
import type { IdeaClipboard } from './ideaBoardClipboard';
import type { IdeaLinkStyle } from './ideaBoardDocument';
import { NO_PEERS, type Viewport } from './ideaBoardSurfaceModel';
import { INITIAL_BOARD_VIEWPORT } from './ideaBoardSurfaceParts';
import { useIdeaBoardGestureState } from './useIdeaBoardGestures';
import type { PendingToolRequest } from './useIdeaBoardIntake';
import { useIdeaBoardSelectionState } from './useIdeaBoardSelection';

export function useIdeaBoardUiState() {
  const [showing, setShowing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const notify = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2600);
  }, []);
  useEffect(
    () => () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    },
    [],
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const boardRootRef = useRef<HTMLDivElement>(null);
  const shareButtonRef = useRef<HTMLButtonElement>(null);
  const [mountAll, setMountAll] = useState(false);
  const gestureState = useIdeaBoardGestureState();
  const [viewport, setViewport] = useState<Viewport>(INITIAL_BOARD_VIEWPORT);
  const [pendingSource, setPendingSource] = useState<string | null>(null);
  const [libraryTab, setLibraryTab] = useState<IdeaLibraryTab | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const compact = useViewportBelow(700);
  const [interactionMode, setInteractionModeState] = useState<IdeaInteractionMode>('select');
  const [spacePan, setSpacePan] = useState(false);
  const [menu, setMenu] = useState<{
    position: { x: number; y: number };
    target: IdeaMenuTarget;
  } | null>(null);
  const [appearance, setAppearance] = useBoardAppearance();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [chromePopover, setChromePopover] = useState<'share' | null>(null);
  const [settingsTab, setSettingsTab] = useState<BoardSettingsTab | null>(null);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [radial, setRadial] = useState<{
    x: number;
    y: number;
    title: string;
    categories: IdeaRadialCategory[];
  } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [actionsExpanded, setActionsExpanded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const linkDefaults: Partial<IdeaLinkStyle> = appearance.linkDefaults;
  const linkDefaultsRef = useRef(linkDefaults);
  linkDefaultsRef.current = linkDefaults;
  const clipboardRef = useRef<IdeaClipboard | null>(null);
  const reducedMotion = useReducedMotion();
  const peers = usePeerSelectionsOptional() ?? NO_PEERS;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const presentingRef = useRef(false);
  const cancelShowMotionRef = useRef<() => void>(() => {});
  const pendingToolRef = useRef<PendingToolRequest | null>(null);
  const followingRef = useRef(false);

  const selection = useIdeaBoardSelectionState();
  const { setSelectedId, setSelectedLink, setMulti, setMultiSections } = selection;

  const setInteractionMode = (mode: IdeaInteractionMode) => {
    setInteractionModeState(mode);
    setPendingSource(null);
    if (mode === 'connect' || mode === 'eraser' || mode === 'laser') {
      setSelectedId(null);
      setSelectedLink(null);
      setMulti([]);
      setMultiSections([]);
    }
  };

  const closeDrawers = () => setLibraryTab(null);
  const openLibrary = (tab: IdeaLibraryTab) => setLibraryTab(tab);

  return {
    showing,
    setShowing,
    notice,
    notify,
    stageRef,
    worldRef,
    boardRootRef,
    shareButtonRef,
    mountAll,
    setMountAll,
    gestureState,
    viewport,
    setViewport,
    viewportRef,
    pendingSource,
    setPendingSource,
    libraryTab,
    setLibraryTab,
    closeDrawers,
    openLibrary,
    editingId,
    setEditingId,
    inlineEditId,
    setInlineEditId,
    renamingId,
    setRenamingId,
    compact,
    interactionMode,
    setInteractionMode,
    spacePan,
    setSpacePan,
    menu,
    setMenu,
    appearance,
    setAppearance,
    density: appearance.density,
    minimapOpen: appearance.minimap,
    paletteOpen,
    setPaletteOpen,
    galleryOpen,
    setGalleryOpen,
    chromePopover,
    setChromePopover,
    settingsTab,
    setSettingsTab,
    outlineOpen,
    setOutlineOpen,
    radial,
    setRadial,
    exportOpen,
    setExportOpen,
    actionsExpanded,
    setActionsExpanded,
    filtersOpen,
    setFiltersOpen,
    linkDefaults,
    linkDefaultsRef,
    clipboardRef,
    reducedMotion,
    peers,
    presentingRef,
    cancelShowMotionRef,
    pendingToolRef,
    followingRef,
    selection,
  };
}
