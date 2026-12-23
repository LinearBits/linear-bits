import type { LucideIcon } from 'lucide-react';
import { paintSpatialGlyph, SPATIAL_PEG_GLYPHS_PRIMARY } from './pegSpatialGlyphsPrimary';

export const SPATIAL_PEG_GLYPHS = {
  ...SPATIAL_PEG_GLYPHS_PRIMARY,
  quote: paintSpatialGlyph('quotation-bookends', [
    ['path', { d: 'M2 20h8v2H2Zm12 0h8v2h-8Z', fill: '#bc955c', stroke: '#856841' }],
    [
      'path',
      {
        d: 'M10 5H7a5 5 0 0 0-5 5v8h7v-7H6c0-2 1-3 4-3Zm12 0h-3a5 5 0 0 0-5 5v8h7v-7h-3c0-2 1-3 4-3Z',
        fill: '#79b9b0',
        stroke: '#477c79',
      },
    ],
    ['path', { d: 'M3 16h5M15 16h5', fill: 'none', stroke: '#b7e6d5', strokeWidth: '0.8' }],
    ['path', { d: 'M10.5 9h2v11h-2Z', fill: '#e9bd7c', stroke: '#a38457', strokeWidth: '0.5' }],
  ]),
  'qr-code': paintSpatialGlyph('qr-luggage-tag', [
    ['path', { d: 'M11 6C6-3 19-3 15 6', fill: 'none', stroke: '#b58456', strokeWidth: '1.4' }],
    ['path', { d: 'm8 5-4 5v12h16V10l-4-5Z', fill: '#e8c17e', stroke: '#ac7c49' }],
    [
      'circle',
      { cx: '12', cy: '7.8', r: '1.2', fill: '#f4f6ef', stroke: '#ac7c49', strokeWidth: '0.65' },
    ],
    [
      'rect',
      { x: '6', y: '11', width: '12', height: '9', rx: '0.7', fill: '#fff9e9', stroke: 'none' },
    ],
    [
      'path',
      {
        d: 'M7.5 12.5h3v3h-3Zm6 0h3v3h-3Zm-6 4.5h3v1.5h-3Zm5.5 0h1v2m1-2h2v2h-1M12 13v2m0 1v1',
        fill: 'none',
        stroke: '#43516b',
        strokeWidth: '0.9',
      },
    ],
  ]),
  question: paintSpatialGlyph('quiz-buzzer', [
    ['path', { d: 'M3 16v4c0 3 18 3 18 0v-4', fill: '#9daacd' }],
    ['ellipse', { cx: '12', cy: '16', rx: '9', ry: '3.7', fill: '#c5cdec' }],
    ['path', { d: 'M5 15V9c0-7 14-7 14 0v6c0 4-14 4-14 0Z', fill: '#ef9198', stroke: '#a85e72' }],
    [
      'path',
      { d: 'M10 8a2 2 0 0 1 4 0c0 2-2 1-2 3', fill: 'none', stroke: '#fff4d7', strokeWidth: '1.3' },
    ],
    ['circle', { cx: '12', cy: '13.5', r: '0.65', fill: '#fff4d7', stroke: 'none' }],
    ['circle', { cx: '17.5', cy: '19.5', r: '0.6', fill: '#87e0b5', stroke: 'none' }],
  ]),
  snowflake: paintSpatialGlyph('snowflake-ornament', [
    ['path', { d: 'M12 1v4', fill: 'none', stroke: '#bb9657', strokeWidth: '0.75' }],
    [
      'circle',
      { cx: '12', cy: '6', r: '1.1', fill: 'none', stroke: '#c69f5d', strokeWidth: '0.8' },
    ],
    [
      'path',
      { d: 'M12 8v14M5 11l14 8M5 19l14-8', fill: 'none', stroke: '#69a7c9', strokeWidth: '2.1' },
    ],
    [
      'path',
      {
        d: 'm9 9 3 3 3-3m-6 12 3-3 3 3M4 14l4 .5L7 11m10 10-1-4 4 .5M4 16l4-.5L7 19m10-10-1 4 4-.5',
        fill: 'none',
        stroke: '#91cce1',
        strokeWidth: '1.25',
      },
    ],
    [
      'circle',
      { cx: '12', cy: '15', r: '1.8', fill: '#dbf4fc', stroke: '#69a7c9', strokeWidth: '0.6' },
    ],
  ]),
  tornado: paintSpatialGlyph('tornado-bottle', [
    ['path', { d: 'M9 4h6v3l3 4v9c0 3-12 3-12 0v-9l3-4Z', fill: '#d3f0f4', stroke: '#679cae' }],
    [
      'rect',
      { x: '8', y: '1.5', width: '8', height: '3', rx: '0.7', fill: '#a88bc4', stroke: '#72628f' },
    ],
    ['path', { d: 'M7 12c3 1 7 1 10 0v8c0 2-10 2-10 0Z', fill: '#a9d9e9', stroke: 'none' }],
    [
      'path',
      {
        d: 'M8 12c9-2 11 3 0 2-4 0 4 5 7 2 3-2-7 2-4 3l2 1',
        fill: 'none',
        stroke: '#788fbf',
        strokeWidth: '1',
      },
    ],
    ['path', { d: 'M8 9v3m0 4v3', fill: 'none', stroke: '#f1feff', strokeWidth: '0.9' }],
  ]),
  yen: paintSpatialGlyph('yen-coin', [
    ['ellipse', { cx: '13', cy: '12', rx: '9', ry: '10', fill: '#c39140', stroke: '#976d37' }],
    ['ellipse', { cx: '11.5', cy: '12', rx: '9', ry: '10', fill: '#f2c36c', stroke: '#a47b39' }],
    [
      'ellipse',
      { cx: '11.5', cy: '12', rx: '7', ry: '8', fill: 'none', stroke: '#ffe6a2', strokeWidth: '1' },
    ],
    [
      'path',
      {
        d: 'm8 7 3.5 5L15 7m-7 5h7m-7 3h7m-3.5-3v6',
        fill: 'none',
        stroke: '#a47b39',
        strokeWidth: '1.25',
      },
    ],
    [
      'path',
      { d: 'm21 8 1-.3m-.7 4H22m-.6 4 1 .2', fill: 'none', stroke: '#e5b360', strokeWidth: '0.65' },
    ],
  ]),
  x: paintSpatialGlyph('crossed-skis', [
    [
      'path',
      { d: 'M4 2c2-1 3 1 4 3l13 15-3 2L5 6C3 4 3 3 4 2Z', fill: '#edaa71', stroke: '#a46744' },
    ],
    [
      'path',
      { d: 'M20 2c-2-1-3 1-4 3L3 20l3 2L19 6c2-2 2-3 1-4Z', fill: '#84bbb7', stroke: '#507f85' },
    ],
    [
      'path',
      { d: 'm5 4 2 2m12-2-2 2M5 20 19 4', fill: 'none', stroke: '#e6f5d9', strokeWidth: '0.65' },
    ],
    [
      'path',
      {
        d: 'm11 12 2 2 2-2-2-2Zm-2 3 2 2 2-2-2-2Z',
        fill: '#5a677f',
        stroke: '#34465f',
        strokeWidth: '0.5',
      },
    ],
    ['path', { d: 'm15 18 2 2', fill: 'none', stroke: '#ffe4ab', strokeWidth: '0.9' }],
  ]),
  scan: paintSpatialGlyph('xray-film', [
    [
      'rect',
      { x: '4', y: '2', width: '16', height: '20', rx: '1', fill: '#354b73', stroke: '#253a5c' },
    ],
    [
      'path',
      {
        d: 'M12 5v14M8 7l4 1 4-1m-8 3 4 1 4-1m-8 3 4 1 4-1m-6 3 2 1 2-1',
        fill: 'none',
        stroke: '#b6d4e4',
        strokeWidth: '0.85',
      },
    ],
    [
      'path',
      {
        d: 'M9 6C4 8 6 15 9 15m6-9c5 2 3 9 0 9',
        fill: 'none',
        stroke: '#8aaccd',
        strokeWidth: '0.8',
      },
    ],
    ['path', { d: 'M6 3.5h3m7 17h2', fill: 'none', stroke: '#d9f1ee', strokeWidth: '0.7' }],
  ]),
  box: paintSpatialGlyph('x-braced-crate', [
    ['path', { d: 'm3 6 5-3 14 2-5 3Z', fill: '#edc994', stroke: '#a67649' }],
    ['path', { d: 'm17 8 5-3v14l-5 3Z', fill: '#b7824e', stroke: '#8e613c' }],
    ['path', { d: 'M3 6 17 8v14L3 20Z', fill: '#d3a168', stroke: '#956a41' }],
    [
      'path',
      { d: 'm3 10 14 2M3 15l14 2m2-10v13', fill: 'none', stroke: '#a17245', strokeWidth: '0.65' },
    ],
    ['path', { d: 'm4 7 12 13m0-11L4 19', fill: 'none', stroke: '#f5d395', strokeWidth: '2.2' }],
    [
      'path',
      {
        d: 'm4.5 8 .1.1m11 11 .1.1m-.1-9 .1.1m-11 8 .1.1',
        fill: 'none',
        stroke: '#90633f',
        strokeWidth: '0.65',
      },
    ],
  ]),
  bed: paintSpatialGlyph('zebra-print-bed', [
    ['path', { d: 'M3 10V4c0-2 18-2 18 0v6', fill: '#bb8c62', stroke: '#805b44' }],
    ['path', { d: 'M3 19v3m18-3v3', fill: 'none', stroke: '#805b44', strokeWidth: '1.8' }],
    ['path', { d: 'M4 8h16l3 10v3H1v-3Z', fill: '#eae9dc', stroke: '#87929d' }],
    [
      'rect',
      {
        x: '5',
        y: '5',
        width: '6',
        height: '4',
        rx: '1.2',
        fill: '#f7efd8',
        stroke: '#b0a78f',
        strokeWidth: '0.55',
      },
    ],
    [
      'rect',
      {
        x: '13',
        y: '5',
        width: '6',
        height: '4',
        rx: '1.2',
        fill: '#f7efd8',
        stroke: '#b0a78f',
        strokeWidth: '0.55',
      },
    ],
    [
      'path',
      { d: 'M3.5 10h17L23 18v3H1v-3Z', fill: '#f9f5e9', stroke: '#87929d', strokeWidth: '0.6' },
    ],
    [
      'path',
      {
        d: 'm5 10 2 3-3 4 1 4H2l.5-4L5 13 3.5 10Zm4 0 3 4-3 4 2 3H8l-1-3 3-4-3-4Zm6 0-2 3 3 4-3 4h3l2-4-3-4 2-3Zm4 0 1 4-2 2 3 5h2l-3-5 2-1Z',
        fill: '#445069',
        stroke: 'none',
      },
    ],
    ['path', { d: 'M1 18h22', fill: 'none', stroke: '#c6c7c4', strokeWidth: '0.6' }],
  ]),
  zoom: paintSpatialGlyph('zoom-lens', [
    ['path', { d: 'm7 3 11 2c7 2 3 17-3 16L4 19Z', fill: '#68768f', stroke: '#374960' }],
    ['path', { d: 'm11 4 4 1c4 1 2 15-2 15l-4-1', fill: '#3f526e', stroke: '#293e59' }],
    [
      'path',
      {
        d: 'm11 6 2 .4m-2 3 2 .4m-2.5 3 2 .4m-3 3 2 .4m-3 2 2 .4',
        fill: 'none',
        stroke: '#98abc1',
        strokeWidth: '0.65',
      },
    ],
    [
      'ellipse',
      {
        cx: '6',
        cy: '11',
        rx: '5',
        ry: '8',
        transform: 'rotate(10 6 11)',
        fill: '#536783',
        stroke: '#304760',
      },
    ],
    [
      'ellipse',
      {
        cx: '6',
        cy: '11',
        rx: '3.4',
        ry: '6.3',
        transform: 'rotate(10 6 11)',
        fill: '#72b7c8',
        stroke: '#b2cfde',
        strokeWidth: '0.65',
      },
    ],
    [
      'ellipse',
      {
        cx: '6',
        cy: '11',
        rx: '2',
        ry: '4',
        transform: 'rotate(10 6 11)',
        fill: '#475f8e',
        stroke: 'none',
      },
    ],
    ['path', { d: 'M5 6c-1 1-1.5 3-1.5 5', fill: 'none', stroke: '#d7f7f7', strokeWidth: '0.9' }],
  ]),
} satisfies Readonly<Record<string, LucideIcon>>;
