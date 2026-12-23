/**
 * Host UI and deferred stylesheet seam for Memory Language
 * (`../linear-memory-language/web/`). Keeps component and CSS imports out of
 * lightweight hook/store consumers.
 */
export { HighlightedCode } from '@/components/code/HighlightedCode';
export { ContentMark } from '@/components/shared/ContentMark';
export { PhotoSceneOverlay } from '@/components/shared/PhotoSceneOverlay';
export { TypeAlongSurfaceSlot } from '@/components/shared/surfaceSlots';
export { ensureThemeShellCssLoaded } from '@/styles/ensureThemeCss';
export { ensureTypeAlongCssLoaded } from '@/styles/ensureWorkspaceCss';
