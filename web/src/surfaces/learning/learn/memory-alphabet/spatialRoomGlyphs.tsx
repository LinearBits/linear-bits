import { createElement, forwardRef, type ReactNode, type SVGProps } from 'react';
import { createLucideIcon, type IconNode, type LucideIcon } from 'lucide-react';

type Node = IconNode[number];
const INK = '#245f64';
const TEAL = '#74c9bf';
const PALE = '#def2ec';
const GOLD = '#ffc84f';
const GOLD_INK = '#8b5d27';

const path = (d: string, fill = 'none', stroke = INK): Node => [
  'path',
  { d, fill, stroke, strokeWidth: '1.1', strokeLinejoin: 'round', strokeLinecap: 'round' },
];
const rect = (
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  rx = 0.7,
): Node => [
  'rect',
  {
    x: String(x),
    y: String(y),
    width: String(width),
    height: String(height),
    rx: String(rx),
    fill,
    stroke: INK,
    strokeWidth: '1',
  },
];
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string): Node => [
  'ellipse',
  { cx: String(cx), cy: String(cy), rx: String(rx), ry: String(ry), fill, stroke: 'none' },
];

export interface SpatialSubjectPosition {
  /** Top-left position and square size, in the cue's 24×24 coordinate system. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

interface SpatialLayers {
  readonly subjectPosition: SpatialSubjectPosition;
  readonly subjectOcclusion: 'none' | 'glass' | 'foreground';
  readonly back: readonly Node[];
  readonly front: readonly Node[];
}

const DEPTH_ROOM: readonly Node[] = [
  path('M1 2h22v21H1Z', '#eef8f2'),
  path('M8 5h8v8H8Z', '#c4e4dc'),
  path('M1 2 8 5m8 0 7-3M8 13l-7 10m15-10 7 10M8 5v8h8V5'),
  path('M5 17h14m-16 4h18', 'none', '#b4d5cc'),
];

export const SPATIAL_CUE_LAYERS = {
  inside: {
    subjectPosition: { x: 8, y: 12.5, size: 8 },
    subjectOcclusion: 'glass',
    back: [
      path('M7 5V3h10v2l3 4v11q0 2-3 2H7q-3 0-3-2V9Z', PALE),
      rect(6, 1, 12, 3, TEAL),
      ellipse(12, 20, 6, 1, '#b4d9ce'),
    ],
    front: [
      [
        'path',
        {
          d: 'M4 9h16v11q0 2-3 2H7q-3 0-3-2Z',
          fill: '#a6dfd8',
          fillOpacity: '.18',
          stroke: INK,
          strokeWidth: '1',
        },
      ],
      path('M6 11v7m12-7v3', 'none', '#fff'),
      ellipse(12, 5, 4.5, 0.7, '#a2d5c9'),
    ],
  },
  under: {
    subjectPosition: { x: 8, y: 13.5, size: 8 },
    subjectOcclusion: 'none',
    back: [
      path('M2 22h20', 'none', '#a6cfc7'),
      rect(4, 8, 2, 13, TEAL),
      rect(18, 8, 2, 13, TEAL),
      path('M6 9h12v3H6Z', '#c5e2da', 'none'),
      ellipse(12, 21, 5, 1, '#b3d2c7'),
    ],
    front: [rect(2, 6, 20, 3, TEAL)],
  },
  'on-top': {
    subjectPosition: { x: 8, y: 8.6, size: 8 },
    subjectOcclusion: 'none',
    back: [
      path('M4 3v19m16-19v19', 'none', '#c5ded7'),
      path('m5 17 4 4v-4m10 0-4 4v-4', PALE),
      ellipse(12, 16.5, 4, 0.6, '#94c4b7'),
    ],
    front: [rect(2, 16, 20, 2.5, TEAL)],
  },
  above: {
    subjectPosition: { x: 8.5, y: 6, size: 7 },
    subjectOcclusion: 'none',
    back: [
      path('M12 1v5', 'none', INK),
      path('m9 12-3 7h12l-3-7Z', '#fff0bc', 'none'),
      rect(9, 17, 6, 3, PALE),
      rect(3, 20, 18, 2, TEAL),
      path('M5 22v1m14-1v1'),
    ],
    front: [path('M9 6q3-3 6 0Z', TEAL)],
  },
  behind: {
    subjectPosition: { x: 6.5, y: 12, size: 9 },
    subjectOcclusion: 'foreground',
    back: [
      path('M2 2h20', 'none', INK),
      path('M3 4h17v18H3Z', PALE, 'none'),
      ellipse(11, 21, 5, 0.8, '#c1d9ce'),
    ],
    front: [
      path('M12 3h10v19l-3-1-3 1-4-1q3-9 0-18Z', TEAL),
      path('M16 4q2 8 0 16m4-16v16', 'none', '#429c94'),
      path('M3 2v2m5-2v2m6-2v2m6-2v2'),
    ],
  },
  'in-front': {
    subjectPosition: { x: 7, y: 13, size: 10 },
    subjectOcclusion: 'none',
    back: [
      rect(3, 1, 18, 21, '#c4e4db'),
      rect(5, 3, 14, 19, TEAL),
      rect(7, 5, 10, 6, '#a8ded1'),
      ellipse(16.5, 13, 0.8, 0.8, INK),
      path('M1 23h22', 'none', '#a8cec2'),
      ellipse(12, 22.5, 6, 0.6, '#aacbc0'),
    ],
    front: [],
  },
  between: {
    subjectPosition: { x: 8.5, y: 13.5, size: 7 },
    subjectOcclusion: 'none',
    back: [
      path('M1 22h22', 'none', '#a2ccbe'),
      rect(3, 5, 3, 15, TEAL),
      rect(18, 5, 3, 15, TEAL),
      rect(2, 3, 5, 2, PALE),
      rect(17, 3, 5, 2, PALE),
      rect(2, 20, 5, 2, PALE),
      rect(17, 20, 5, 2, PALE),
      ellipse(12, 20, 4, 0.7, '#b4d5c8'),
    ],
    front: [],
  },
  beside: {
    subjectPosition: { x: 14, y: 14.5, size: 7 },
    subjectOcclusion: 'none',
    back: [
      rect(3, 5, 8, 8, TEAL),
      rect(2, 13, 10, 3, '#a2dbce'),
      path('M4 16v5m6-5v5'),
      path('M1 22h22', 'none', '#a6cdbf'),
      ellipse(17.5, 21, 4, 0.7, '#b4d5c8'),
    ],
    front: [],
  },
  entry: {
    subjectPosition: { x: 9, y: 15, size: 7 },
    subjectOcclusion: 'none',
    back: [
      path('M5 20V2h14v18Z', PALE),
      path('M7 20V4h10v16Z', '#b4dcd0'),
      path('m7 4 6 3v12l-6 1Z', TEAL),
      ellipse(11.5, 12, 0.5, 0.7, INK),
      path('m5 20-3 3h20l-3-3Z', '#c7e8df'),
      path('M4 20h16', 'none', INK),
    ],
    front: [path('M3 23h18', 'none', '#a1c7ba')],
  },
  corner: {
    subjectPosition: { x: 8.5, y: 12, size: 7 },
    subjectOcclusion: 'none',
    back: [
      path('M2 7 12 2v16L2 23Z', '#b6e0d5'),
      path('m12 2 10 5v16l-10-5Z', '#e0f3ea'),
      path('m2 23 10-5 10 5Z', '#c3ddcf'),
      path('M12 2v16L2 23m10-5 10 5'),
      ellipse(12, 19, 4, 0.7, '#a7c9ba'),
    ],
    front: [],
  },
  near: {
    subjectPosition: { x: 7, y: 12, size: 10 },
    subjectOcclusion: 'none',
    back: [...DEPTH_ROOM, ellipse(12, 22, 6, 0.8, '#acd0c0')],
    front: [],
  },
  far: {
    subjectPosition: { x: 10.25, y: 9, size: 3.5 },
    subjectOcclusion: 'none',
    back: [...DEPTH_ROOM, ellipse(12, 12.8, 2.1, 0.3, '#92b5a5')],
    front: [],
  },
} as const satisfies Readonly<Record<string, SpatialLayers>>;

export type SpatialRoomCueId = keyof typeof SPATIAL_CUE_LAYERS;

function memoryOrb({ x, y, size }: SpatialSubjectPosition): Node[] {
  const cx = x + size / 2;
  const cy = y + size / 2;
  return [
    [
      'circle',
      {
        cx: String(cx),
        cy: String(cy),
        r: String(size * 0.43),
        fill: GOLD,
        stroke: GOLD_INK,
        strokeWidth: String(Math.min(1, size * 0.11)),
        'data-memory-orb': '',
      },
    ],
    ellipse(cx - size * 0.16, cy - size * 0.18, size * 0.09, size * 0.15, '#fff4c6'),
    ellipse(cx - size * 0.14, cy, size * 0.035, size * 0.05, GOLD_INK),
    ellipse(cx + size * 0.14, cy, size * 0.035, size * 0.05, GOLD_INK),
    [
      'path',
      {
        d: `M${cx - size * 0.12} ${cy + size * 0.15}q${size * 0.12} ${size * 0.12} ${size * 0.24} 0`,
        fill: 'none',
        stroke: GOLD_INK,
        strokeWidth: String(size * 0.055),
        strokeLinecap: 'round',
      },
    ],
  ];
}

function keyedNodes(name: string, nodes: readonly Node[]): IconNode {
  return nodes.map(([tag, attrs], index) => [tag, { ...attrs, key: `${name}-${index}` }]);
}

function spatialGlyph(id: SpatialRoomCueId): LucideIcon {
  const art = SPATIAL_CUE_LAYERS[id];
  return createLucideIcon(
    `room-${id}`,
    keyedNodes(id, [...art.back, ...memoryOrb(art.subjectPosition), ...art.front]),
  );
}

export const SPATIAL_ROOM_GLYPHS = {
  inside: spatialGlyph('inside'),
  under: spatialGlyph('under'),
  'on-top': spatialGlyph('on-top'),
  above: spatialGlyph('above'),
  behind: spatialGlyph('behind'),
  'in-front': spatialGlyph('in-front'),
  between: spatialGlyph('between'),
  beside: spatialGlyph('beside'),
  entry: spatialGlyph('entry'),
  corner: spatialGlyph('corner'),
  near: spatialGlyph('near'),
  far: spatialGlyph('far'),
} as const satisfies Readonly<Record<SpatialRoomCueId, LucideIcon>>;

function renderNodes(nodes: readonly Node[], prefix: string) {
  return nodes.map(([tag, attrs], index) =>
    createElement(String(tag), { ...attrs, key: `${prefix}-${index}` }),
  );
}

export interface SpatialCueArtProps extends Omit<SVGProps<SVGSVGElement>, 'id'> {
  id: SpatialRoomCueId;
  /** SVG content drawn on a 24×24 grid; its size is fitted into the cue's item position. */
  subject?: ReactNode;
}

export const SpatialCueArt = forwardRef<SVGSVGElement, SpatialCueArtProps>(function SpatialCueArt(
  { id, subject, children, ...props },
  ref,
) {
  const art = SPATIAL_CUE_LAYERS[id];
  const { x, y, size } = art.subjectPosition;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      ref={ref}
      {...props}
    >
      <g data-spatial-layer="back">{renderNodes(art.back, 'back')}</g>
      <g data-spatial-layer="subject">
        {subject === undefined ? (
          renderNodes(memoryOrb(art.subjectPosition), 'orb')
        ) : (
          <g transform={`translate(${x} ${y}) scale(${size / 24})`}>{subject}</g>
        )}
      </g>
      <g data-spatial-layer="front">{renderNodes(art.front, 'front')}</g>
      {children}
    </svg>
  );
});

function timeGlyph(id: string, sky: string, nodes: Node[]): LucideIcon {
  return createLucideIcon(
    `room-time-${id}`,
    keyedNodes(id, [
      rect(1, 1, 22, 22, sky, 2),
      path('M1 14h22v9H1Z', id === 'night' ? '#345c67' : '#d7e4cd', 'none'),
      ...nodes,
      path('M1 14h22', 'none', id === 'night' ? '#789ca2' : '#99bca7'),
      rect(10.5, 11, 3, 7, id === 'night' ? '#76a9ab' : TEAL),
    ]),
  );
}

export const ROOM_TIME_GLYPHS = {
  dawn: timeGlyph('dawn', '#ffe7bd', [
    [
      'circle',
      {
        cx: '4',
        cy: '11',
        r: '2.5',
        fill: '#ffce58',
        stroke: '#b78130',
        strokeWidth: '.7',
        'data-time-part': 'sun',
      },
    ],
    [
      'path',
      { d: 'm12 18 10 3-3 1-8-4Z', fill: '#87aaa0', stroke: 'none', 'data-time-part': 'shadow' },
    ],
    path('M5 7V3m-2 2 2-2 2 2', 'none', '#b57b3e'),
  ]),
  noon: timeGlyph('noon', '#daf4fa', [
    [
      'circle',
      {
        cx: '12',
        cy: '5',
        r: '2.5',
        fill: '#ffd05c',
        stroke: '#b78130',
        strokeWidth: '.7',
        'data-time-part': 'sun',
      },
    ],
    path('M12 1v1m0 6v1M8 5H7m9 0h1M9 2l-1-1m7 1 1-1', 'none', '#d7a241'),
    [
      'ellipse',
      {
        cx: '12',
        cy: '18.4',
        rx: '2.2',
        ry: '.6',
        fill: '#91b3a4',
        stroke: 'none',
        'data-time-part': 'shadow',
      },
    ],
  ]),
  dusk: timeGlyph('dusk', '#f3c8bd', [
    [
      'circle',
      {
        cx: '20',
        cy: '11',
        r: '2.4',
        fill: '#f5a368',
        stroke: '#b77448',
        strokeWidth: '.7',
        'data-time-part': 'sun',
      },
    ],
    [
      'path',
      { d: 'm12 18-10 3 3 1 8-4Z', fill: '#879fac', stroke: 'none', 'data-time-part': 'shadow' },
    ],
    path('M19 3v4m-2-2 2 2 2-2', 'none', '#a56f61'),
  ]),
  night: timeGlyph('night', '#283b67', [
    [
      'path',
      {
        d: 'M19 2a4 4 0 1 0 3 6c-4 1-6-3-3-6Z',
        fill: '#fff0b3',
        stroke: '#dcc998',
        strokeWidth: '.7',
        'data-time-part': 'moon',
      },
    ],
    path('M5 4v2M4 5h2m3 3v2M8 9h2', 'none', '#d7e5ff'),
    ellipse(14, 3, 0.6, 0.6, '#e2edff'),
    ellipse(20, 11, 0.6, 0.6, '#e2edff'),
  ]),
} as const satisfies Readonly<Record<string, LucideIcon>>;
