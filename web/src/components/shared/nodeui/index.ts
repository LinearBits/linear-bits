/**
 * Node design system — barrel re-export. Implementation split across `nodeui/*`
 * modules; import from here to keep the canvas-facing API stable.
 */
export { Chip, EmptyState, Meter, Pill } from '@linearbits/design/components';
export { difficultyTone } from '@linearbits/design/ui/tone';
export {
  FIT_VIEW_DURATION_MS,
  NODE_W,
  nodeText,
  nodeTextWrap,
  nodeIconGlyph,
  RADIUS_CTRL,
  RADIUS_SHELL,
} from '@linearbits/design/tokens';
export { Label, Hint, Btn, Field, TextInput, TextArea } from '@/components/shared/formControls';
export { VizFitBox, MiniTabs } from '@/components/shared/vizFit';
export {
  computeVizFitLayout,
  resolveMeasureSize,
  resolveVizStageMeasureSize,
} from '@/lib/canvas/vizFitMeasure';

export type { HeaderDensity } from './nodeHeader';
export {
  PanelBody,
  PanelHeader,
  PanelHeaderActions,
  PanelHeaderGrip,
  PanelHeaderIcon,
  PanelHeaderMeta,
  PanelHeaderTitle,
} from './nodeHeader';
export type { PanelHeaderActionVariant, PanelHeaderMenuItem } from './nodeActions';
export { PanelHeaderAction, PanelHeaderMenu } from './nodeActions';

export { Section, ControlsAccordion } from './sections';
export { Stat, StatGrid } from './stats';
export { DefRow, Banner, Spark } from './display';
export { SearchInput, Option, Row, CheckRow } from './interactive';
