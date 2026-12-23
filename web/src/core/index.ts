export { definePlugin, normalizeCanvasMode } from './types';
export type {
  CanvasMode,
  CodePiece,
  Frame,
  Move,
  PluginCode,
  PluginViewProps,
  ProblemPlugin,
  QuizChoice,
  QuizQuestion,
  RunnerCase,
  RunnerCaseComparator,
  RunnerJsonValue,
  SampleInput,
  Tone,
  VizTransition,
} from './types';
export { getLoadedPlugin, getProblemAnimations, loadPlugin, problemIdFor } from './registry';
export type { PluginGroup, PluginMetaEntry } from './registry';
export { usePlayer } from './usePlayer';
export type { Player } from './usePlayer';
export {
  SIDEBAR_ONLY_PANELS,
  createPanelByType,
  getPanelConfig,
  modeBuiltins,
  modeOptional,
  panelTitle,
  panelsConfig,
} from './panelRegistry';
export type { PanelConfigEntry, PanelRunState } from './panelRegistry';
export {
  BUILD_MODE_FOR_ALIAS,
  PANEL_ALIASES,
  PANEL_KIND_ALIASES,
  initialBuildModeFor,
  isPanelAlias,
  resolvePanelKind,
} from './panelAliases';
export type { InitialBuildMode } from './panelAliases';
export type { InputBuilderKind } from './effectTypes';
