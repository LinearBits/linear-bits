/**
 * URL routing utilities for the app's deep-link routes (mobile deck, workspace).
 * Page names live in the pathname; hash carries per-page state.
 */
export {
  APP_PAGES,
  JOBS_SCHEDULER_SUBPATH,
  LEGACY_LEARN_PATHS,
  LEGACY_TOP_LEVEL_PATHS,
  MOVED_PATH_PREFIXES,
  NESTED_PAGE_FAMILIES,
  SIMPLE_ROUTES,
  buildAppUrl,
  cmsPagePath,
  currentAppHistoryState,
  currentAppHref,
  decodeRoutePart,
  getAppBasePath,
  getHashBody,
  isLegacyLearnPathname,
  jobsPublicSubpath,
  loginRedirectTarget,
  movedPathname,
  navigateToAppUrl,
  notifyRouterLocationChanged,
  pagePath,
  parseCmsPageSlugFromPathname,
  parsePageFromPathname,
  pathnameRest,
  pushAppUrl,
  readCurrentPage,
  redirectLegacyLearnPath,
  redirectLoginPath,
  redirectMovedPath,
  registerRouterNavigate,
  registerShellPageSync,
  replaceAppUrl,
  subscribeAppUrl,
  writeAppUrl,
} from './appRoute';
export type { AppPage, SimpleEnters, SimpleRoute, SimpleRouteName } from './appRoute';
export { buildMobileModeUrl, isMobileHash, parseMobileHash, writeMobileHash } from './mobileRoute';
export type { MobileHashTarget } from './mobileRoute';
export {
  dojoTabHref,
  parseDojoHash,
  readDojoTab,
  resetDojoRouteForTests,
  returnToDojoHub,
  writeDojoHash,
} from './dojoRoute';
export type { DojoHashTarget, DojoTab } from './dojoRoute';
export { isSceneHash, parseSceneHash, sceneHashBody, writeSceneHash } from './sceneRoute';
export type { SceneHashTarget } from './sceneRoute';
export {
  parseStudioGalleryProblemId,
  studioGalleryHashBody,
  studioGalleryShareUrl,
  subscribeStudioGalleryHash,
  writeStudioGalleryHash,
} from './studioGalleryRoute';
export {
  bindMemoryRoomsUrlHost,
  isMemoryRoomsFoyerTarget,
  isMemoryRoomsHash,
  isPlainMemoryRoomTarget,
  memoryRoomsHashBody,
  memoryRoomsUrlIsHosted,
  parseMemoryRoomsHash,
  writeMemoryRoomsHash,
} from './memoryRoomsRoute';
export type { MemoryRoomsHashTarget, MemoryRoomsUrlHost, WalkScope } from './memoryRoomsRoute';
export { parseVimHash, writeVimHash } from './vimRoute';
export type { VimHashTarget } from './vimRoute';
export { isEmbedCanvasEnabled, isEmbedMode, isEmbedReadOnly } from './embedMode';
export {
  GLOBAL_OVERLAY_KEYS,
  OVERLAY_QUERY_KEYS,
  SHARE_QUERY_KEYS,
  parseSearchString,
  searchForAppPage,
  searchWithoutShareParams,
  shareRewriteKeeps,
} from './shareQuery';
export type { OverlayKey } from './shareQuery';
