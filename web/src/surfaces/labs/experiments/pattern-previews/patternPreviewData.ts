export const PATTERN_PREVIEW_CANVAS_IDS = [
  'soft-sequence',
  'orbit-lock',
  'hex-ripple',
  'ribbon-binary',
  'constellation',
  'mirror-fold',
  'nested-echo',
  'wave-harmonics',
  'step-ladder',
  'grid-spotlight',
] as const;

export type PatternPreviewCanvasId = (typeof PATTERN_PREVIEW_CANVAS_IDS)[number];

export type PatternPreviewDef = {
  id: PatternPreviewCanvasId;
  title: string;
  blurb: string;
};

export const PATTERN_PREVIEWS: readonly PatternPreviewDef[] = [
  {
    id: 'soft-sequence',
    title: 'Soft Sequence Cells',
    blurb: 'Alternating chips with a soft sweep that fills the missing mark.',
  },
  {
    id: 'orbit-lock',
    title: 'Orbit Lock',
    blurb: 'Nested arcs and tokens; the outer ring clicks shut when the pattern locks.',
  },
  {
    id: 'hex-ripple',
    title: 'Hex Ripple',
    blurb: 'A small hex lattice where matching cells ripple and the odd one rings.',
  },
  {
    id: 'ribbon-binary',
    title: 'Ribbon Binary',
    blurb: 'A curved ribbon of square and circle marks; the last mark draws itself.',
  },
  {
    id: 'constellation',
    title: 'Constellation Draw',
    blurb: 'Nodes and thin edges stroke into a constellation; the last star blooms.',
  },
  {
    id: 'mirror-fold',
    title: 'Mirror Fold',
    blurb: 'A geometric glyph completes itself across a vertical fold line.',
  },
  {
    id: 'nested-echo',
    title: 'Nested Echo',
    blurb: 'Concentric frames with staggered pulse — abstract and premium.',
  },
  {
    id: 'wave-harmonics',
    title: 'Wave Harmonics',
    blurb: 'Two soft curves fall into phase; dots mark the intersections.',
  },
  {
    id: 'step-ladder',
    title: 'Step Ladder',
    blurb: 'Ascending shape steps; the top dashed step solidifies.',
  },
  {
    id: 'grid-spotlight',
    title: 'Grid Spotlight',
    blurb: 'A mini-grid under a sliding spotlight that lands on the empty cell.',
  },
] as const;

const PREVIEW_BY_ID = new Map(PATTERN_PREVIEWS.map((preview) => [preview.id, preview]));

export function isPatternPreviewCanvasId(
  value: string | undefined,
): value is PatternPreviewCanvasId {
  return value !== undefined && PREVIEW_BY_ID.has(value as PatternPreviewCanvasId);
}

export function getPatternPreview(id: PatternPreviewCanvasId): PatternPreviewDef {
  return PREVIEW_BY_ID.get(id)!;
}
