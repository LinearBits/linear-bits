import type { SessionMeta } from '@/lib/session';
import type { TrackId } from '@/content/taxonomy';
import type { CanvasMode } from '@/core/types';
import type { SimpleEnters } from '@/lib/navigation/appRoute';
import type { ThemePreset } from '@/styles/themes/themePresets';
import type { LayoutPreset } from '@/lib/canvas/layoutPrefs';
import type {
  AppRoute,
  CanvasAddPanel,
  CanvasHudProps,
  CanvasInterviewControls,
  CanvasProjectApi,
  Contrast,
  Density,
  HubPage,
  LayoutDir,
  Palette,
  RightSidebarTab,
  Theme,
  Tweaks,
} from './workspace';

export interface WorkspaceAppearanceCtx {
  theme: Theme;
  setTheme: (t: Theme) => void;
  density: Density;
  setDensity: (d: Density) => void;
  cycleDensity: () => void;
  palette: Palette;
  setPalette: (p: Palette) => void;
  contrast: Contrast;
  setContrast: (c: Contrast) => void;
  themePreset: ThemePreset;
  setThemePreset: (t: ThemePreset) => void;
  layoutPreset: LayoutPreset;
  setLayoutPreset: (p: LayoutPreset) => void;
  tweaks: Tweaks;
  toggleTweak: (k: keyof Tweaks) => void;
  /** Absolute tweak patch — prefer over toggleTweak when hydrating from server. */
  setTweaks: (patch: Partial<Tweaks>) => void;
}

export type SettingsTab = 'appearance' | 'profile' | 'extensions' | (string & {});

export interface WorkspaceChromeCtx {
  menuOpen: boolean;
  setMenuOpen: (b: boolean) => void;
  rightOpen: boolean;
  setRightOpen: (b: boolean) => void;
  rightWide: boolean;
  setRightWide: (b: boolean) => void;
  present: boolean;
  setPresent: (b: boolean) => void;
  focusCanvas: boolean;
  setFocusCanvas: (b: boolean) => void;
  toggleFocusCanvas: () => void;
  dir: LayoutDir;
  setDir: (d: LayoutDir) => void;
  sidePanelTab: string | null;
  setSidePanelTab: (id: string | null) => void;
  rightTab: RightSidebarTab;
  setRightTab: (tab: RightSidebarTab) => void;
  /** Canvas publishers. Each value lives in its own context so a publish re-renders
   *  only its readers: `useWorkspaceCanvasAdd()`, `useWorkspaceCanvasProject()`,
   *  `useWorkspaceCanvasHud()` (churns on every selection / undo-state change) and
   *  `useWorkspaceCanvasInterview()`. */
  setCanvasAdd: (v: CanvasAddPanel | null) => void;
  setCanvasProject: (v: CanvasProjectApi | null) => void;
  setCanvasHud: (v: CanvasHudProps | null) => void;
  setCanvasInterview: (v: CanvasInterviewControls | null) => void;
  settingsOpen: boolean;
  setSettingsOpen: (b: boolean) => void;
  settingsTab: SettingsTab;
  setSettingsTab: (tab: SettingsTab) => void;
  openSettings: (tab?: SettingsTab) => void;
  tracePreviewOpen: boolean;
  setTracePreviewOpen: (b: boolean) => void;
  mobileTransportOpen: boolean;
  setMobileTransportOpen: (b: boolean) => void;
  fitCanvasSignal: number;
  requestFitCanvas: () => void;
  /** True on phone-sized viewports; chrome renders as overlay drawers. */
  isMobile: boolean;
}

/**
 * `SimpleEnters` carries the plain page navigators (`enterProfile`,
 * `enterPricing`, …) — one member per entry in `SIMPLE_ROUTES`, documented
 * there. They are typed context members exactly as before; they are just no
 * longer restated here, so a page cannot be added to the table and left off the
 * context or vice versa.
 */
export interface WorkspaceNavigationCtx extends SimpleEnters {
  mode: CanvasMode;
  setMode: (m: CanvasMode) => void;
  activeItemId: string;
  /** Low-level item id setter — prefer {@link openProblem} when opening a problem from UI. */
  setActiveItemId: (id: string) => void;
  activeTopicId: string | null;
  setActiveTopicId: (id: string | null) => void;
  /** Browse track (Data Structures, Algorithms, Design, Interview Prep). */
  activeTrackId: TrackId | null;
  setActiveTrackId: (id: TrackId | null) => void;
  /** Browse category within a track — opens flat problem grid. */
  activeCategoryId: string | null;
  setActiveCategoryId: (id: string | null) => void;
  /** Top-level view: 'home' = landing launchpad, 'workspace' = canvas/studio. */
  route: AppRoute;
  /** Return to the home launchpad (writes `/home`). */
  goHome: () => void;
  /** Enter the workspace; pass an item id to open that problem directly. */
  enterWorkspace: (itemId?: string) => void;
  /** Enter the Library at an optional track/category and persist that browse state in the URL. */
  enterBrowse: (
    trackId?: TrackId | null,
    categoryId?: string | null,
    opts?: { replace?: boolean },
  ) => void;
  /** Open the interview console canvas. */
  /** `canvas`: a problem id — open that problem's study canvas. */
  enterCanvas: (opts?: { view?: 'ideas' | 'design' | 'tools'; canvas?: string }) => void;
  /** Standalone canvas layout variant (always interview for canvas focus). */
  canvasVariant: 'plain' | 'interview';
  /** Open a problem in a specific workspace mode (play or learn). */
  enterProblemInMode: (id: string, mode: CanvasMode) => void;
  /** Open a problem in the workspace and leave browse grids. */
  /** `replace` takes the current history entry (an overlay's) when the open commits at once. */
  openProblem: (
    id: string,
    options?: { stage?: string; returnToLibrary?: boolean; replace?: boolean },
  ) => void;
  problemSourceNotice: { itemId: string; itemTitle: string } | null;
  dismissProblemSourceNotice: () => void;
  reportProblemSourceUnavailable: (itemId: string, itemTitle: string) => void;
  /** True while a problem page is open (hides browse grids). */
  problemFocused: boolean;
  setProblemFocused: (b: boolean) => void;
  /** Return from a problem page to the browse grid when one is active. */
  backToBrowse: () => void;
  /** Product session kind derived from navigation (collab room overrides via {@link useWorkspaceSession}). */
  session: SessionMeta;
  /** Enter the full-screen mobile swipe deck; pass a category id to open that category directly. */
  enterMobile: (categoryId?: string, itemId?: string) => void;
  /** Enter the Vim Dojo maze trainer; pass a level id to open that level directly. */
  enterVim: (levelId?: string) => void;
  /** Enter the algorithm Dojo Hub; pass a game id (and level id) to open a game directly. */
  enterDojo: (gameId?: string, levelId?: string) => void;
  /** Enter the two-player games arcade; pass a room code to join that room directly. */
  enterGames: (roomCode?: string) => void;
  /** Active hub canvas page (dashboard, gallery, plans, or focused item kind). */
  hubPage: HubPage;
  setHubPage: (page: HubPage) => void;
  /** Open the learning map: the Atlas, or one course's canvas (writes `/learn/map[/{courseId}]`). */
  enterCourseMap: (courseId?: string | null) => void;
  /** Open an item from a course map — Back returns to that course's map. */
  openProblemFromMap: (id: string, courseId: string, stage?: 'run') => void;
  /** Enter the "My Learning" dashboard; `{ replace: true }` for redirects. */
  enterLearn: (
    tab?: string | null | unknown,
    opts?: { replace?: boolean } | unknown,
  ) => boolean | void;
  /** Enter the boards and interviews tab of My Learning (`/learn#collaboration`). */
  enterInterviews: () => void;
  /** Enter the Scheduling tab of My Learning (`/learn#scheduling`). */
  enterCalendly: () => void;
  /** Enter the certifications tab of My Learning (`/learn#certifications`). */
  enterCertifications: () => void;
  /** Enter the visual problem scene book, optionally on one problem's spread. */
  enterScenes: (problemId?: string | null) => void;
  /**
   * Enter the walkable Memory House, optionally standing in one problem's room;
   * `{ replace: true }` for redirects, so Back does not land on the redirect.
   */
  enterMemoryRooms: (problemId?: string | null, opts?: { replace?: boolean }) => void;
  /** Enter the interview prep plans hub. */
  enterPlans: () => void;
  /** Enter the mind map deck, optionally on one topic's map. */
  enterMindMaps: (tabId?: string) => void;
  enterTech: (skillId?: string) => void;
  /** Enter the experiments labs; pass a section (tokenizers/algorithms/design) to open it directly. */
  enterExperiments: (section?: string) => void;
  /**
   * The guided first-room walk (`/start`): walk a room and recall it, then see
   * its first review scheduled. Pass a step id (`room` | `done`) to deep-link.
   */
  enterOnboarding: (step?: string) => void;
  /** Open the separately deployed admin app (is_admin only). */
  enterAdmin: () => void;
  /**
   * Navigate to an already-built in-app URL and resync every navigation slice
   * from it. The `enter*` navigators know which URL to build for a destination;
   * this is for callers that already hold one, such as the tab strip restoring
   * a tab. External and cross-app URLs are ignored.
   */
  navigateToAppUrl: (url: string, opts?: { replace?: boolean }) => boolean | void;
}

/** Stable navigation setters and route/problem launchers, split from mutable state. */
export type WorkspaceNavigationActionsCtx = Omit<
  WorkspaceNavigationCtx,
  | 'mode'
  | 'activeItemId'
  | 'activeTopicId'
  | 'activeTrackId'
  | 'activeCategoryId'
  | 'route'
  | 'canvasVariant'
  | 'problemSourceNotice'
  | 'problemFocused'
  | 'session'
  | 'hubPage'
>;
