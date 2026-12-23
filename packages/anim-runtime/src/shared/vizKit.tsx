/**
 * Plugin visualization kit — symmetric typography and inspector primitives.
 *
 * ESLint (optional): ban hardcoded `text-[Npx]` in `src/plugins/**` — use vizText / vizKit instead.
 * Enforced by: npm run check-plugin-typography
 */
export { vizText, vizPad } from './vizTokens';
export { resolveRailRootIcon, resolveRailRootTone, type RailRootTone } from './vizIcons';
export {
  type VizBoardProps,
  captionFromMove,
  useFrameState,
  CollapsibleDetails,
  VizHint,
  VizCaption,
  VizEmpty,
  VizInspector,
  VizValue,
  VizStatRow,
  PathDisplay,
  CharCell,
  DpHeader,
  DpCell,
  ExprToken,
  VizBoard,
  VizStage,
} from './vizKitPrimitives';
export {
  RailSection,
  RailSubsection,
  type TreeNode,
  VizTree,
  type RailStackItem,
  RailStack,
  type RailStep,
  RailSteps,
  RailGroup,
  RailResult,
} from './vizKitRail';
export { type StatKVInput, RailStat, VizStatStrip, VizStatGroup, VizStat } from './vizKitStats';
