import type { ReactElement } from 'react';
import {
  SCENE_HEIGHT,
  SCENE_WIDTH,
  SHAPE_COLORS,
  shapeTransform,
  type MemorySceneTemplate,
} from './memorySceneCardCreatorModel';
import type {
  MemorySceneBackgroundId,
  MemorySceneShape,
  MemorySceneShapeKind,
} from './studioMemorySceneState';

type StrokeProps = {
  fill: 'none';
  stroke: 'currentColor';
  strokeWidth: number;
  strokeLinecap: 'round';
  strokeLinejoin: 'round';
};

/** One 64×64 drawing per shape kind; every kind must have one. */
const SHAPE_DRAWINGS: Readonly<
  Record<MemorySceneShapeKind, (shared: StrokeProps, shape: MemorySceneShape) => ReactElement>
> = {
  dog: (shared) => (
    <g {...shared}>
      <ellipse cx="29" cy="37" rx="19" ry="12" fill="currentColor" opacity="0.14" />
      <circle cx="47" cy="29" r="11" fill="var(--panel)" />
      <path d="M40 21 42 10 49 20M53 21l7-8-1 13M10 34 2 26M18 47v9M35 47v9" />
      <circle cx="50" cy="27" r="1.6" fill="currentColor" stroke="none" />
      <path d="M54 33c3 2 5 1 7-1" />
    </g>
  ),
  burger: (shared) => (
    <g {...shared}>
      <path d="M12 27c1-12 10-19 20-19s19 7 20 19Z" fill="currentColor" opacity="0.18" />
      <path d="M10 29h44M13 36h38l-5 7H18ZM13 45h38v7H13Z" />
      <path d="m16 35 7 4 8-4 8 4 9-4" />
      <circle cx="24" cy="17" r="1" fill="currentColor" stroke="none" />
      <circle cx="37" cy="14" r="1" fill="currentColor" stroke="none" />
    </g>
  ),
  crane: (shared) => (
    <g {...shared}>
      <path d="M8 53h48M18 53V17h30M25 17 49 6v11M32 17v26M28 43h8l-2 8h-4Z" />
      <path d="M14 26h35M18 17l14 9 16-9" />
      <rect x="10" y="45" width="17" height="8" rx="2" fill="currentColor" opacity="0.14" />
    </g>
  ),
  crate: (shared) => (
    <g {...shared}>
      <rect x="10" y="10" width="44" height="44" rx="5" fill="currentColor" opacity="0.13" />
      <path d="m15 15 34 34M49 15 15 49M10 24h44M10 41h44" />
    </g>
  ),
  shelf: (shared) => (
    <g {...shared}>
      <rect x="7" y="10" width="50" height="44" rx="4" fill="currentColor" opacity="0.08" />
      <path d="M7 25h50M7 40h50M23 10v44M40 10v44M12 54v5M52 54v5" />
    </g>
  ),
  arrow: (shared) => (
    <g {...shared}>
      <path d="M7 32h43M39 18l14 14-14 14" />
      <path d="M10 27v10" opacity="0.42" />
    </g>
  ),
  star: (shared) => (
    <path
      {...shared}
      d="m32 6 7.5 15.2 16.8 2.4-12.1 11.8 2.9 16.7L32 44.2 16.9 52l2.9-16.6L7.7 23.6l16.8-2.4Z"
      fill="currentColor"
      fillOpacity="0.18"
    />
  ),
  heart: (shared) => (
    <path
      {...shared}
      d="M32 53S8 40 8 21c0-9 12-14 24-2 12-12 24-7 24 2 0 19-24 32-24 32Z"
      fill="currentColor"
      fillOpacity="0.18"
    />
  ),
  bubble: (shared) => (
    <g {...shared}>
      <path d="M10 10h44v32H31L19 53l2-11H10Z" fill="currentColor" opacity="0.13" />
      <path d="M19 22h26M19 31h18" />
    </g>
  ),
  warning: (shared) => (
    <g {...shared}>
      <path d="M32 7 58 55H6Z" fill="currentColor" opacity="0.16" />
      <path d="M32 22v16" />
      <circle cx="32" cy="46" r="2" fill="currentColor" stroke="none" />
    </g>
  ),
  hero: (shared) => (
    <g {...shared}>
      <circle cx="32" cy="14" r="8" fill="var(--panel)" />
      <path d="M22 28 8 39l12 2 4 17M42 28l14 11-12 2-4 17M23 27h18l-2 22H25Z" />
      <path d="M41 29 56 24l-8 25-9-7" fill="currentColor" opacity="0.14" />
      <path d="m28 31 4 4 4-4" />
    </g>
  ),
  label: (shared, shape) => (
    <g {...shared}>
      <rect x="3" y="15" width="58" height="34" rx="10" fill="var(--panel)" />
      <text
        x="32"
        y="36"
        fill="currentColor"
        stroke="none"
        textAnchor="middle"
        fontFamily="var(--mono)"
        fontSize="9"
        fontWeight="800"
      >
        {shape.text || 'REMEMBER'}
      </text>
    </g>
  ),
};

export function ShapeSymbol({
  shape,
  compact = false,
}: {
  shape: MemorySceneShape;
  compact?: boolean;
}) {
  const draw = SHAPE_DRAWINGS[shape.kind] as
    | (typeof SHAPE_DRAWINGS)[MemorySceneShapeKind]
    | undefined;
  if (!draw) return null;
  return draw(
    {
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: compact ? 3.5 : 3,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    },
    shape,
  );
}

export function SceneBackground({
  background,
  patternId,
}: {
  background: MemorySceneBackgroundId;
  patternId: string;
}) {
  const night = background === 'night';
  return (
    <>
      <defs>
        <pattern id={`${patternId}-grid`} width="32" height="32" patternUnits="userSpaceOnUse">
          <path
            d="M32 0H0V32"
            fill="none"
            stroke={night ? '#87a0c8' : 'currentColor'}
            strokeOpacity="0.12"
          />
        </pattern>
        <pattern id={`${patternId}-dots`} width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.7" fill={night ? '#87a0c8' : 'currentColor'} opacity="0.18" />
        </pattern>
      </defs>
      <rect
        width={SCENE_WIDTH}
        height={SCENE_HEIGHT}
        rx="22"
        fill={night ? '#101b2d' : 'var(--panel2)'}
      />
      <rect
        width={SCENE_WIDTH}
        height={SCENE_HEIGHT}
        rx="22"
        fill={`url(#${patternId}-${background === 'dots' ? 'dots' : 'grid'})`}
      />
    </>
  );
}

export function TemplateThumbnail({ template }: { template: MemorySceneTemplate }) {
  return (
    <svg viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`} aria-hidden="true">
      <SceneBackground background={template.background} patternId={`preview-${template.id}`} />
      {template.shapes.map((shape) => (
        <g
          key={shape.id}
          transform={shapeTransform(shape)}
          style={{ color: SHAPE_COLORS[shape.color] }}
        >
          <ShapeSymbol shape={shape} compact />
        </g>
      ))}
    </svg>
  );
}
