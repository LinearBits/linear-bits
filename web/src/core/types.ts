/**
 * Re-export plugin/runtime contracts from the side-effect-free core/types subpath.
 * Do not import from `@linear-anim/runtime` here — that barrel pulls boards/viz/kit
 * and would keep the HTML splash up until the whole runtime graph evaluates.
 */
export type {
  Tone,
  Move,
  Frame,
  SampleInput,
  RunnerJsonValue,
  RunnerCaseComparator,
  RunnerCase,
  VizTransition,
  PluginViewProps,
  CanvasMode,
  PluginCode,
  CodePiece,
  QuizChoice,
  QuizQuestion,
  ProblemPlugin,
} from '@linear-anim/runtime/core/types';
export { normalizeCanvasMode, definePlugin } from '@linear-anim/runtime/core/types';
