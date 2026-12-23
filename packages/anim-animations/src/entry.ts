export {
  DesignJigsaw,
  GROUP_LOADERS,
  PLUGIN_GROUPS,
  curatedPlugins,
  getDesignMermaid,
  hasDesignJigsaw,
  hasDesignMermaid,
  isAlgorithmCanvasView,
  markAlgorithmCanvasView,
} from './index';
export type { DesignMermaidPage, DesignMermaidSpec, PluginGroup } from './index';
export {
  loadAnimation,
  invalidateAnimation,
  listAnimationMeta,
  getAnimationMeta,
  listCurated,
  listProblems,
  getProblem,
  getAnimationsForProblem,
  problemIdForAnimation,
  type AnimationMeta,
  type ProblemMeta,
} from './registry';
