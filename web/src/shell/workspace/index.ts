/**
 * Public surface of the workspace shell.
 *
 * This barrel reaches `ModeRouter`, which mounts the canvas and learning
 * studio. Two leaves other features need — `useWorkspaceSession` and the
 * `RuntimeErrorFallback` set — are therefore imported from their own modules
 * instead: routing them through here would make canvas and learn import the
 * very barrel that mounts them.
 */
export {
  buildInterviewCommands,
  parseCommandSelectionKey,
  resolveCommandSelection,
  type CommandPaletteCommand,
} from './commandPaletteModel';
export { readCommandPaletteRecentIds, recordCommandPaletteRecentId } from './commandPaletteHistory';
export { ModeRouter } from './ModeRouter';
export { PresentationModeHint } from './PresentationModeHint';
export {
  ShortcutsHelpHost,
  ShortcutsOverlay,
  WORKSPACE_SHORTCUTS,
  LEARNING_STUDIO_SHORTCUTS,
} from './ShortcutsOverlay';
export {
  closeShortcutsHelp,
  openShortcutsHelp,
  setShortcutsHelpOpen,
  useShortcutsHelpOpen,
} from './shortcutsHelpStore';
export {
  resolveWorkspaceFallbackTarget,
  resolveWorkspaceSurface,
  type WorkspaceFallbackTarget,
  type WorkspaceSurface,
} from './surface';
export { workspaceSessionMeta } from '@/lib/session';
export { useWorkspaceKeyboard } from './useWorkspaceKeyboard';
export { useWorkspaceRuntime } from '@/hooks/useWorkspaceRuntime';
