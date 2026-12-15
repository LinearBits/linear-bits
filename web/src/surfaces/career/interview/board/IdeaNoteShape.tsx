import type { IdeaShape } from './ideaBoardDocument';

export const IDEA_SHAPE_OPTIONS: { value: IdeaShape; label: string }[] = [
  { value: 'card', label: 'Card' },
  { value: 'pill', label: 'Terminal' },
  { value: 'circle', label: 'Circle' },
  { value: 'diamond', label: 'Decision' },
  { value: 'hexagon', label: 'Preparation' },
  { value: 'cylinder', label: 'Database' },
  { value: 'parallelogram', label: 'Input / output' },
];

/** Shapes apply to text cards; rich bodies (code, sketch, image, problem, room) stay cards. */
export function shapeAllowed(kind: string): boolean {
  return kind === 'idea' || kind === 'question' || kind === 'decision';
}

function shapePath(shape: IdeaShape, w: number, h: number): string {
  const i = 1.5;
  switch (shape) {
    case 'diamond':
      return `M ${w / 2} ${i} L ${w - i} ${h / 2} L ${w / 2} ${h - i} L ${i} ${h / 2} Z`;
    case 'hexagon': {
      const k = Math.min(w * 0.2, h * 0.45);
      return `M ${k} ${i} L ${w - k} ${i} L ${w - i} ${h / 2} L ${w - k} ${h - i} L ${k} ${h - i} L ${i} ${h / 2} Z`;
    }
    case 'parallelogram': {
      const k = Math.min(w * 0.16, 36);
      return `M ${k} ${i} L ${w - i} ${i} L ${w - k} ${h - i} L ${i} ${h - i} Z`;
    }
    case 'cylinder': {
      const ry = Math.min(18, h * 0.12);
      return [
        `M ${i} ${ry}`,
        `A ${w / 2 - i} ${ry - i} 0 0 1 ${w - i} ${ry}`,
        `L ${w - i} ${h - ry}`,
        `A ${w / 2 - i} ${ry - i} 0 0 1 ${i} ${h - ry}`,
        'Z',
        `M ${i} ${ry}`,
        `A ${w / 2 - i} ${ry - i} 0 0 0 ${w - i} ${ry}`,
      ].join(' ');
    }
    case 'circle':
      return `M ${w / 2} ${i} A ${w / 2 - i} ${h / 2 - i} 0 1 1 ${w / 2 - 0.01} ${i} Z`;
    case 'pill': {
      const r = h / 2 - i;
      return `M ${r + i} ${i} L ${w - r - i} ${i} A ${r} ${r} 0 0 1 ${w - r - i} ${h - i} L ${r + i} ${h - i} A ${r} ${r} 0 0 1 ${r + i} ${i} Z`;
    }
    default:
      return '';
  }
}

/** Flowchart silhouette drawn behind a shaped card (React Flow's shapes example). */
export function IdeaNoteShape({
  shape,
  width,
  height,
}: {
  shape: IdeaShape;
  width: number;
  height: number;
}) {
  if (shape === 'card') return null;
  return (
    <svg
      className="idea-board__shape"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
    >
      <path d={shapePath(shape, width, height)} />
    </svg>
  );
}
