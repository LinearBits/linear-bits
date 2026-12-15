/**
 * Layout barrel — re-exports presets, wiring, algorithms, and edge styles.
 * Canvas layout/edge preference data + types live in `@/lib/canvas/layoutPrefs`.
 * `./layoutGraph` (dagre/ELK) is deliberately absent: every panel node loads this
 * barrel, and only the canvas frame builders need the graph engines.
 */
export {
  type LayoutPreset,
  type LayoutVisualizeOptions,
  type BgVariant,
  type EdgePathType,
  type EdgeOpts,
} from '@/lib/canvas/layoutPrefs';

export { SIDEBAR_ONLY_PANELS } from '../../../../core/panelRegistry';

export { layoutCap, layoutFixedWidth, CANVAS_MARGIN } from '../tokens';

export * from './layoutPresets';
export * from './layoutWiring';
export * from './layoutAlgorithms';
export * from './edgeStyles';
export * from './canvasSnap';
