import { createLucideIcon, type LucideIcon } from 'lucide-react';
import { SPATIAL_PEG_GLYPHS } from './pegSpatialGlyphs';
import { TANGIBLE_PEG_GLYPHS } from './pegTangibleGlyphs';
import type { PegGlyphId } from './pegGlyphs';

export const PEG_ILLUSTRATIONS = {
  ring: createLucideIcon('peg-gold-ring', [
    [
      'circle',
      {
        cx: '12',
        cy: '12',
        r: '7.5',
        fill: 'none',
        stroke: '#b57419',
        strokeWidth: '5',
        key: 'rim',
      },
    ],
    [
      'circle',
      {
        cx: '12',
        cy: '11.5',
        r: '7.5',
        fill: 'none',
        stroke: '#ffc843',
        strokeWidth: '3',
        key: 'gold',
      },
    ],
    [
      'path',
      {
        d: 'M6 8a7 7 0 0 1 6-4',
        fill: 'none',
        stroke: '#fff6c4',
        strokeWidth: '1.5',
        key: 'shine',
      },
    ],
  ]),
  candle: createLucideIcon('peg-painted-candle', [
    ['ellipse', { cx: '12', cy: '21', rx: '7', ry: '1.4', fill: '#9b88e3', key: 'dish' }],
    ['rect', { x: '8', y: '10', width: '8', height: '10', rx: '1.5', fill: '#68d7c1', key: 'wax' }],
    ['path', { d: 'M8 11h3v4a1 1 0 0 0 2 0v-4h3', fill: '#e1fff0', key: 'drip' }],
    [
      'path',
      { d: 'M12 9c-5-2-2-5 0-8 0 4 5 5 0 8Z', fill: '#ff9e38', stroke: '#c5702d', key: 'flame' },
    ],
    ['path', { d: 'M12 7V6', stroke: '#fff8ce', key: 'light' }],
  ]),
  heart: createLucideIcon('peg-painted-heart', [
    [
      'path',
      {
        d: 'M12 21 3.5 12.5C-3 5.5 6-2 12 5c6-7 15 .5 8.5 7.5Z',
        fill: '#fa688a',
        stroke: '#a13b63',
        key: 'heart',
      },
    ],
    [
      'path',
      { d: 'M5 9c-1-3 2-4 3-3', fill: 'none', stroke: '#ffd0df', strokeWidth: '2', key: 'shine' },
    ],
  ]),
  tree: createLucideIcon('peg-painted-tree', [
    ['rect', { x: '10', y: '16', width: '4', height: '6', rx: '1', fill: '#b87945', key: 'trunk' }],
    ['path', { d: 'm12 2 7 9h-3l5 7H3l5-7H5Z', fill: '#47bf8c', stroke: '#246b54', key: 'leaves' }],
    ['path', { d: 'm12 5-3 5m3 2-4 4', fill: 'none', stroke: '#b9f4b0', key: 'shine' }],
  ]),
  door: createLucideIcon('peg-painted-door', [
    ['rect', { x: '4', y: '2', width: '16', height: '20', rx: '1', fill: '#e4c994', key: 'frame' }],
    ['path', { d: 'M7 5h10v17H7Z', fill: '#304870', key: 'inside' }],
    ['path', { d: 'm7 5 7-2v17l-7 2Z', fill: '#7d9ef4', key: 'door' }],
    ['circle', { cx: '11.5', cy: '13', r: '1', fill: '#ffd267', stroke: 'none', key: 'handle' }],
  ]),
  hand: createLucideIcon('peg-painted-hand', [
    [
      'path',
      {
        d: 'M7 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v9c0 5-3 7-6 7-4 0-6-3-8-6l-2-3c-1-2 1-3 2-2Z',
        fill: '#eead7e',
        stroke: '#8b503b',
        key: 'hand',
      },
    ],
    ['path', { d: 'M10 15q3-2 6 0', fill: 'none', stroke: '#b97051', key: 'palm' }],
  ]),
  snail: createLucideIcon('peg-painted-snail', [
    ['path', { d: 'M3 17c3 0 10 1 13-2l1-4 3 1v5c0 4-10 4-16 3Z', fill: '#ffca70', key: 'body' }],
    ['circle', { cx: '9', cy: '12', r: '7', fill: '#ac85ed', key: 'shell' }],
    [
      'path',
      { d: 'M9 15a3 3 0 1 1 3-3c0 1-1 2-2 1', fill: 'none', stroke: '#e8d5ff', key: 'spiral' },
    ],
    ['path', { d: 'm17 11-1-3m4 4 2-3', fill: 'none', key: 'antenna' }],
    ['circle', { cx: '18.5', cy: '14', r: '0.6', fill: '#243763', stroke: 'none', key: 'eye' }],
  ]),
  axe: createLucideIcon('peg-painted-axe', [
    ['path', { d: 'm5 21 9-17 3 2-9 17Z', fill: '#bc8451', stroke: '#68412d', key: 'handle' }],
    [
      'path',
      { d: 'm12 4 8-2c-2 3-1 6 2 8l-7 3-3-3Z', fill: '#abd9f0', stroke: '#375b77', key: 'blade' },
    ],
    ['path', { d: 'm18 4-3 1 1 4', fill: 'none', stroke: '#e9fbff', key: 'shine' }],
  ]),
  hourglass: createLucideIcon('peg-painted-hourglass', [
    [
      'path',
      {
        d: 'M6 3h12c0 5-1 6-4 9 3 3 4 4 4 9H6c0-5 1-6 4-9-3-3-4-4-4-9Z',
        fill: '#e9fcff',
        key: 'glass',
      },
    ],
    ['path', { d: 'm8 6 4 5 4-5Zm-1 14 5-6 5 6Z', fill: '#f5bd50', stroke: 'none', key: 'sand' }],
    ['path', { d: 'M5 2h14M5 22h14', stroke: '#9871d1', strokeWidth: '3', key: 'frame' }],
  ]),
  umbrella: createLucideIcon('peg-painted-umbrella', [
    [
      'path',
      {
        d: 'M12 3v16c0 4 6 4 6 0',
        fill: 'none',
        stroke: '#845c47',
        strokeWidth: '2',
        key: 'handle',
      },
    ],
    ['path', { d: 'M2 12a10 10 0 0 1 20 0Z', fill: '#ff8eb0', stroke: '#ac4c72', key: 'canopy' }],
    [
      'path',
      { d: 'M8 12c0-6 4-10 4-10s4 4 4 10Z', fill: '#ffe18f', stroke: '#ac4c72', key: 'panel' },
    ],
  ]),
  balloon: createLucideIcon('peg-painted-balloon', [
    ['path', { d: 'M12 14c-4 4 4 5 0 9', fill: 'none', key: 'string' }],
    ['path', { d: 'm12 14-2 3h4Z', fill: '#ed779d', key: 'knot' }],
    [
      'ellipse',
      { cx: '12', cy: '8', rx: '7', ry: '7.5', fill: '#fa81a3', stroke: '#a9446c', key: 'balloon' },
    ],
    [
      'path',
      { d: 'M8 8c0-2 1-3 2-3', fill: 'none', stroke: '#ffe7f0', strokeWidth: '2', key: 'shine' },
    ],
  ]),
  apple: createLucideIcon('peg-painted-apple', [
    [
      'path',
      {
        d: 'M12 7c-9-7-14 5-7 13 3 3 5 0 7 0s4 3 7 0c7-8 2-20-7-13Z',
        fill: '#fa7775',
        stroke: '#a44749',
        key: 'apple',
      },
    ],
    [
      'path',
      {
        d: 'M12 7V3m0 2c1-4 4-4 6-3-1 3-3 4-6 3Z',
        fill: '#83cc73',
        stroke: '#437847',
        key: 'leaf',
      },
    ],
    [
      'path',
      { d: 'M6 11c-1 2-1 4 0 5', fill: 'none', stroke: '#ffd4c5', strokeWidth: '2', key: 'shine' },
    ],
  ]),
  rocket: createLucideIcon('peg-painted-rocket', [
    [
      'path',
      { d: 'M9 17c-3 0-5 3-5 5 3 0 6-1 7-4', fill: '#ffc251', stroke: '#d48837', key: 'flame' },
    ],
    ['path', { d: 'M10 8H6l-3 6 5 1m8-1v4l-6 3-1-5', fill: '#fa889c', key: 'fins' }],
    ['path', { d: 'M8 15C8 8 15 2 22 2c0 7-6 14-13 14Z', fill: '#fff5df', key: 'rocket' }],
    ['circle', { cx: '16', cy: '8', r: '2.5', fill: '#7bcae9', key: 'window' }],
  ]),
  bell: createLucideIcon('peg-painted-bell', [
    ['circle', { cx: '12', cy: '20', r: '2', fill: '#e28a3e', key: 'clapper' }],
    [
      'path',
      { d: 'M5 14v-4a7 7 0 0 1 14 0v4l3 4H2Z', fill: '#ffd15e', stroke: '#a77432', key: 'bell' },
    ],
    [
      'path',
      { d: 'M8 11c0-3 1-4 3-4', fill: 'none', stroke: '#fff0bc', strokeWidth: '2', key: 'shine' },
    ],
    ['path', { d: 'M12 1v2', stroke: '#a77432', key: 'top' }],
  ]),
  sailboat: createLucideIcon('peg-painted-sailboat', [
    ['path', { d: 'M12 2v16', fill: 'none', stroke: '#856142', key: 'mast' }],
    ['path', { d: 'M10 4 2 15h8Z', fill: '#ff8c9f', key: 'sail-left' }],
    ['path', { d: 'm14 6 7 9h-7Z', fill: '#fff4da', key: 'sail-right' }],
    ['path', { d: 'M2 18h20l-4 4H6Z', fill: '#f2ba64', key: 'boat' }],
  ]),
  snowman: createLucideIcon('peg-painted-snowman', [
    ['circle', { cx: '12', cy: '16', r: '6', fill: '#f4fcff', key: 'body' }],
    ['circle', { cx: '12', cy: '7', r: '4', fill: '#fff', key: 'head' }],
    ['path', { d: 'M7 3h10M9 3V0h6v3', fill: '#697ec3', key: 'hat' }],
    ['path', { d: 'M8 11h8m-3 0v5', stroke: '#f77d9b', strokeWidth: '2.8', key: 'scarf' }],
    ['path', { d: 'm12 7 3 1-3 1Z', fill: '#f5a052', stroke: 'none', key: 'nose' }],
    ['circle', { cx: '10.5', cy: '6', r: '0.5', fill: '#243763', stroke: 'none', key: 'eye' }],
  ]),
  ...SPATIAL_PEG_GLYPHS,
  ...TANGIBLE_PEG_GLYPHS,
} satisfies Partial<Record<PegGlyphId, LucideIcon>>;
