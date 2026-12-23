import { createLucideIcon } from 'lucide-react';

/* ── Nouns Lucide has no icon for ──────────────────────────────────────────
   Drawn on Lucide's own 24×24 / stroke-2 / round-cap grid so they sit beside
   the imported glyphs without reading as a second icon set. Stroke only — a
   filled shape here would out-weigh every Lucide neighbour on the same card. */

export const Candle = createLucideIcon('peg-candle', [
  ['path', { d: 'M9 21V11a3 3 0 0 1 6 0v10', key: 'body' }],
  ['path', { d: 'M6.5 21h11', key: 'dish' }],
  [
    'path',
    {
      d: 'M12 8.2c1.7-1.2 2.1-2.4 1.3-3.8C12.9 3.6 12.4 3 12 2c-.4 1-.9 1.6-1.3 2.4-.8 1.4-.4 2.6 1.3 3.8Z',
      key: 'flame',
    },
  ],
]);

export const Swan = createLucideIcon('peg-swan', [
  [
    'path',
    { d: 'M3 18.5c2.4 1.6 5 2.4 7.8 2.4 5 0 8.4-3 8.4-7 0-2.2-1.4-3.7-3.3-3.7', key: 'body' },
  ],
  [
    'path',
    { d: 'M15.9 10.2c0-3.2-1.3-5.7-3.9-5.7-1.7 0-2.9 1.1-2.9 2.7 0 1.2.8 2 2 2', key: 'neck' },
  ],
  ['path', { d: 'm9.3 7.4-2.4-.9', key: 'beak' }],
  ['path', { d: 'M8.2 15.2c1.7 1.7 3.8 2.3 6.2 1.8', key: 'wing' }],
]);

export const Shoe = createLucideIcon('peg-shoe', [
  [
    'path',
    {
      d: 'M2 17.3h16.6c2 0 3.4-.9 3.4-2.3 0-1.3-1.2-2-2.8-2.5l-5-1.6L11.6 7H8v4.5H2Z',
      key: 'upper',
    },
  ],
  ['path', { d: 'M2 17.3V20h20v-2.7', key: 'sole' }],
  ['path', { d: 'm9.6 11.7 2.2 1', key: 'lace-a' }],
  ['path', { d: 'm10.4 9.3 2.4 1.2', key: 'lace-b' }],
]);

export const Hook = createLucideIcon('peg-hook', [
  ['path', { d: 'M12 3.5v8.7a4.2 4.2 0 0 1-8.4 0', key: 'shank' }],
  ['path', { d: 'm3.6 12.2-1.8 2.2', key: 'barb-a' }],
  ['path', { d: 'm3.6 12.2 2.2 1.6', key: 'barb-b' }],
  ['path', { d: 'M9 3.5h6', key: 'eye' }],
]);

export const Snowman = createLucideIcon('peg-snowman', [
  ['circle', { cx: '12', cy: '7.5', r: '3', key: 'head' }],
  ['circle', { cx: '12', cy: '16', r: '5.4', key: 'belly' }],
  ['path', { d: 'M9 4.4h6', key: 'brim' }],
  ['path', { d: 'M10.4 4.4V2.2h3.2v2.2', key: 'hat' }],
  ['path', { d: 'M6.8 13.4 3.2 11.4', key: 'arm-l' }],
  ['path', { d: 'm17.2 13.4 3.6-2', key: 'arm-r' }],
]);

export const Gate = createLucideIcon('peg-gate', [
  ['path', { d: 'M4 4v16', key: 'post-l' }],
  ['path', { d: 'M20 4v16', key: 'post-r' }],
  ['path', { d: 'M12 8v8', key: 'post-m' }],
  ['path', { d: 'M4 8h16', key: 'rail-a' }],
  ['path', { d: 'M4 12h16', key: 'rail-b' }],
  ['path', { d: 'M4 16h16', key: 'rail-c' }],
]);

export const Balloon = createLucideIcon('peg-balloon', [
  [
    'path',
    {
      d: 'M12 3a6.2 6.2 0 0 1 6.2 6.2c0 3.7-3.5 6.8-6.2 8.2-2.7-1.4-6.2-4.5-6.2-8.2A6.2 6.2 0 0 1 12 3Z',
      key: 'body',
    },
  ],
  ['path', { d: 'M12 17.4c-1 1.2-.6 2.2.3 3 .9.8 1.3 1.6.7 3', key: 'string' }],
]);

export const Igloo = createLucideIcon('peg-igloo', [
  ['path', { d: 'M2 18a10 10 0 0 1 20 0', key: 'dome' }],
  ['path', { d: 'M2 18h20', key: 'ground' }],
  ['path', { d: 'M9 18v-3.2a3 3 0 0 1 6 0V18', key: 'door' }],
  ['path', { d: 'M4.4 13.4h3.8', key: 'brick-l' }],
  ['path', { d: 'M15.8 13.4h3.8', key: 'brick-r' }],
  ['path', { d: 'M8.2 9.4h7.6', key: 'brick-t' }],
]);

export const Jar = createLucideIcon('peg-jar', [
  ['path', { d: 'M8 2.8h8v3.4H8z', key: 'lid' }],
  ['path', { d: 'M6.8 6.2h10.4V18a3.2 3.2 0 0 1-3.2 3.2h-4A3.2 3.2 0 0 1 6.8 18Z', key: 'body' }],
  ['path', { d: 'M6.8 11h10.4', key: 'label' }],
]);

export const Jellyfish = createLucideIcon('peg-jellyfish', [
  ['path', { d: 'M4 12.4a8 7.4 0 0 1 16 0z', key: 'bell' }],
  ['path', { d: 'M7.2 12.4c0 3-1 4.2-1 6.2', key: 'arm-a' }],
  ['path', { d: 'M10.6 12.4c0 3.6-1 5.2-.5 8.4', key: 'arm-b' }],
  ['path', { d: 'M13.4 12.4c0 3.6 1 5.2.5 8.4', key: 'arm-c' }],
  ['path', { d: 'M16.8 12.4c0 3 1 4.2 1 6.2', key: 'arm-d' }],
]);

export const Kite = createLucideIcon('peg-kite', [
  ['path', { d: 'M12 2.2 20 9.4l-8 9.4-8-9.4z', key: 'sail' }],
  ['path', { d: 'M4 9.4h16', key: 'spar' }],
  ['path', { d: 'M12 2.2v16.6', key: 'spine' }],
  ['path', { d: 'M12 18.8c-1.7 1.2-.7 2.5.4 3', key: 'tail' }],
]);

export const Nest = createLucideIcon('peg-nest', [
  ['path', { d: 'M3 13.4c0 4.2 4 6.4 9 6.4s9-2.2 9-6.4', key: 'bowl' }],
  ['path', { d: 'M3 13.4c2-1.7 5-2.5 9-2.5s7 .8 9 2.5', key: 'rim' }],
  ['ellipse', { cx: '9.8', cy: '9.4', rx: '2', ry: '2.6', key: 'egg-a' }],
  ['ellipse', { cx: '14.4', cy: '10', rx: '1.8', ry: '2.3', key: 'egg-b' }],
]);

export const Octopus = createLucideIcon('peg-octopus', [
  ['path', { d: 'M6 12.6a6 6 0 0 1 12 0v1.8H6z', key: 'head' }],
  ['path', { d: 'M10 10.4h.01', key: 'eye-l' }],
  ['path', { d: 'M14 10.4h.01', key: 'eye-r' }],
  ['path', { d: 'M7 14.4c-1 2.2-2.7 2.9-4.2 2.7', key: 'arm-a' }],
  ['path', { d: 'M10 14.4c-.6 2.8-1.6 4.3-3 5.4', key: 'arm-b' }],
  ['path', { d: 'M14 14.4c.6 2.8 1.6 4.3 3 5.4', key: 'arm-c' }],
  ['path', { d: 'M17 14.4c1 2.2 2.7 2.9 4.2 2.7', key: 'arm-d' }],
]);

export const Quill = createLucideIcon('peg-quill', [
  [
    'path',
    { d: 'M21 2.6c-6.7 0-12.2 4.7-13.6 11.2L6.6 18l4.1-1C17.1 15.2 21 9.5 21 2.6Z', key: 'vane' },
  ],
  ['path', { d: 'M15 8c-2.7 1.9-4.7 4.4-5.9 7.2', key: 'spine' }],
  ['path', { d: 'm6.6 18-3.3 3.3', key: 'nib' }],
]);

export const Queen = createLucideIcon('peg-queen', [
  ['path', { d: 'm5 5.6 2.6 6.4h8.8L19 5.6l-3.5 2.8L12 2.8 8.5 8.4z', key: 'crown' }],
  ['path', { d: 'M7.6 12c0 3.2-.6 5.2-1.6 6.8h12c-1-1.6-1.6-3.6-1.6-6.8', key: 'body' }],
  ['path', { d: 'M5 21.2h14', key: 'base' }],
]);

export const Ufo = createLucideIcon('peg-ufo', [
  [
    'path',
    {
      d: 'M2.6 13.2c0-1.8 4.2-3.2 9.4-3.2s9.4 1.4 9.4 3.2-4.2 3.2-9.4 3.2-9.4-1.4-9.4-3.2Z',
      key: 'saucer',
    },
  ],
  ['path', { d: 'M8 10.6a4 4 0 0 1 8 0', key: 'dome' }],
  ['path', { d: 'M7.6 13.6h.01', key: 'light-a' }],
  ['path', { d: 'M12 14h.01', key: 'light-b' }],
  ['path', { d: 'M16.4 13.6h.01', key: 'light-c' }],
  ['path', { d: 'm9 16.2-3 5', key: 'beam-l' }],
  ['path', { d: 'm15 16.2 3 5', key: 'beam-r' }],
]);

export const Volcano = createLucideIcon('peg-volcano', [
  ['path', { d: 'M2 20h20L15.6 9.4H8.4z', key: 'cone' }],
  ['path', { d: 'M8.4 9.4h7.2', key: 'crater' }],
  ['path', { d: 'M10.2 6.4c0-1.5 1.4-1.7 1.4-3.2', key: 'smoke-a' }],
  ['path', { d: 'M14 6.4c0-1.7-1.6-2.1-1.2-3.8', key: 'smoke-b' }],
]);

export const Whale = createLucideIcon('peg-whale', [
  ['path', { d: 'M2 13c0-3.4 3.6-6.2 8-6.2 3.5 0 6.6 1.8 7.8 4.4', key: 'back' }],
  ['path', { d: 'M2 13c0 3.1 2.7 5.2 6.2 5.2h5.9c2.9 0 5.2-1.7 5.8-4.2', key: 'belly' }],
  ['path', { d: 'm19.6 14.2 2.4 2.9-.4-6.8-2.1 1.9', key: 'tail' }],
  ['path', { d: 'M7.6 6.2c.2-1.7 1.4-2.7 2.7-2.7', key: 'spout' }],
  ['path', { d: 'M6 12h.01', key: 'eye' }],
]);

export const Xylophone = createLucideIcon('peg-xylophone', [
  ['path', { d: 'M3 5h18', key: 'bar-a' }],
  ['path', { d: 'M4 9.4h15', key: 'bar-b' }],
  ['path', { d: 'M5 13.8h12', key: 'bar-c' }],
  ['path', { d: 'M6 18.2h9', key: 'bar-d' }],
  ['circle', { cx: '17.6', cy: '15.6', r: '1.6', key: 'head' }],
  ['path', { d: 'm18.6 17 2.6 4', key: 'stick' }],
]);

export const Yacht = createLucideIcon('peg-yacht', [
  ['path', { d: 'M2.8 17.6h18.4l-2.4 3.6H5.2z', key: 'hull' }],
  ['path', { d: 'M12.6 3v14.6', key: 'mast' }],
  ['path', { d: 'M12.6 5.6 18.6 16h-6z', key: 'main' }],
  ['path', { d: 'M11 6.6 6 16h5z', key: 'jib' }],
]);

export const Yoyo = createLucideIcon('peg-yoyo', [
  ['circle', { cx: '12', cy: '15.4', r: '6', key: 'disc' }],
  ['circle', { cx: '12', cy: '15.4', r: '1.6', key: 'axle' }],
  ['path', { d: 'M12 13.8V3.2', key: 'string' }],
  ['path', { d: 'M9.4 3.2h5.2', key: 'finger' }],
]);

export const Zipper = createLucideIcon('peg-zipper', [
  ['path', { d: 'M9 2.4v7.8', key: 'track-l' }],
  ['path', { d: 'M15 2.4v7.8', key: 'track-r' }],
  ['path', { d: 'M9 4h-2M9 6.6h-2M9 9.2h-2', key: 'teeth-l' }],
  ['path', { d: 'M15 4h2M15 6.6h2M15 9.2h2', key: 'teeth-r' }],
  ['path', { d: 'M8.6 10.2h6.8l-1.4 3.2h-4z', key: 'slider' }],
  ['path', { d: 'M12 13.4v8.2', key: 'pull' }],
]);

export const Zeppelin = createLucideIcon('peg-zeppelin', [
  [
    'path',
    { d: 'M2 12c0-2.9 4.5-5.2 10-5.2s10 2.3 10 5.2-4.5 5.2-10 5.2S2 14.9 2 12Z', key: 'envelope' },
  ],
  ['path', { d: 'm20.6 9.6 1.8-2.2', key: 'fin-a' }],
  ['path', { d: 'm20.6 14.4 1.8 2.2', key: 'fin-b' }],
  ['path', { d: 'M9.8 17.2h4.4v2.6H9.8z', key: 'gondola' }],
]);

export const Iron = createLucideIcon('peg-iron', [
  ['path', { d: 'M2.6 17.4h18.8c0-5-4-9-9-9H8.6a6 6 0 0 0-6 6z', key: 'body' }],
  ['path', { d: 'M2.6 17.4h18.8V20H2.6z', key: 'plate' }],
  ['path', { d: 'M8 8.4V7a2.6 2.6 0 0 1 2.6-2.6h5.8A2.6 2.6 0 0 1 19 7v1.4', key: 'handle' }],
]);

export const Jet = createLucideIcon('peg-jet', [
  [
    'path',
    {
      d: 'M12 2.4c1.3 1.6 2 3.6 2 5.6v2.4l6.6 3.8v2.4L14 14.8v3.2l2.2 1.8v1.8L12 20.4l-4.2 1.2v-1.8l2.2-1.8v-3.2L3.4 16.6v-2.4L10 10.4V8c0-2 .7-4 2-5.6Z',
      key: 'plane',
    },
  ],
]);

export const Pumpkin = createLucideIcon('peg-pumpkin', [
  [
    'path',
    { d: 'M12 6.4c-4.4 0-8 3.4-8 7.6s3.6 7.6 8 7.6 8-3.4 8-7.6-3.6-7.6-8-7.6Z', key: 'body' },
  ],
  ['path', { d: 'M12 6.4V3.6c1.6-.4 2.7 0 3.2 1.2', key: 'stem' }],
  ['path', { d: 'm9 12 1.6 2.2H7.4z', key: 'eye-l' }],
  ['path', { d: 'm15 12 1.6 2.2h-3.2z', key: 'eye-r' }],
  ['path', { d: 'M8.4 16.8c1.3 1.4 5.9 1.4 7.2 0', key: 'grin' }],
]);

export const Kettle = createLucideIcon('peg-kettle', [
  [
    'path',
    { d: 'M5 10h12a2 2 0 0 1 2 2v4a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5v-4a2 2 0 0 1 2-2Z', key: 'body' },
  ],
  ['path', { d: 'm19 12.4 2.6-2.2v4.4L19 15.6', key: 'spout' }],
  ['path', { d: 'M8.4 9.8c0-3 1.6-4.6 3.6-4.6s3.6 1.6 3.6 4.6', key: 'handle' }],
  ['path', { d: 'M12 5.2V3.4', key: 'knob' }],
]);

export const Owl = createLucideIcon('peg-owl', [
  [
    'path',
    {
      d: 'M12 3.6c-3.6 0-6.4 2.8-6.4 6.4 0 1.1.3 2.2.8 3.1-.5 1-.8 2.1-.8 3.3 0 3 2.9 5.2 6.4 5.2s6.4-2.2 6.4-5.2c0-1.2-.3-2.3-.8-3.3.5-.9.8-2 .8-3.1 0-3.6-2.8-6.4-6.4-6.4Z',
      key: 'body',
    },
  ],
  ['circle', { cx: '9.2', cy: '9.4', r: '1.8', key: 'eye-l' }],
  ['circle', { cx: '14.8', cy: '9.4', r: '1.8', key: 'eye-r' }],
  ['path', { d: 'm12 11.6 1.2 2h-2.4z', key: 'beak' }],
]);

export const Quiver = createLucideIcon('peg-quiver', [
  ['path', { d: 'M7 9.4h7.4v9.4a2.6 2.6 0 0 1-2.6 2.6H9.6A2.6 2.6 0 0 1 7 18.8z', key: 'tube' }],
  ['path', { d: 'M7 12.6h7.4', key: 'band' }],
  ['path', { d: 'M8.6 9.4V3.2', key: 'shaft-a' }],
  ['path', { d: 'M11 9.4V2.2', key: 'shaft-b' }],
  ['path', { d: 'M13.4 9.4V3.8', key: 'shaft-c' }],
  [
    'path',
    { d: 'm7.4 4.4 1.2-1.2 1.2 1.2M9.8 3.4 11 2.2l1.2 1.2M12.2 5l1.2-1.2 1.2 1.2', key: 'fletch' },
  ],
]);

export const Yarn = createLucideIcon('peg-yarn', [
  ['circle', { cx: '11', cy: '12.6', r: '7', key: 'ball' }],
  ['path', { d: 'M5.4 8.4c3.7.7 7.4 3 9.4 6.7', key: 'wrap-a' }],
  ['path', { d: 'M7.6 6.2c2.6 2.2 4.8 5.6 5.6 9.4', key: 'wrap-b' }],
  ['path', { d: 'M17.7 8.6c-2.4 1.2-4.4 3.4-5.4 6', key: 'wrap-c' }],
  ['path', { d: 'M17.8 17.4c1.6 1 2.6 2 3.2 3.6', key: 'thread' }],
]);

export const ZebraCrossing = createLucideIcon('peg-zebra-crossing', [
  ['path', { d: 'M2.6 20.4 6.2 3.6h2.4L5 20.4z', key: 'bar-a' }],
  ['path', { d: 'M8.2 20.4 11.8 3.6h2.4l-3.6 16.8z', key: 'bar-b' }],
  ['path', { d: 'M13.8 20.4 17.4 3.6h2.4l-3.6 16.8z', key: 'bar-c' }],
]);

export const Violin = createLucideIcon('peg-violin', [
  [
    'path',
    {
      d: 'M12 8.6c-2.9 0-5 1.6-5 4 0 1.2.6 2.2 1.5 2.9-.9.7-1.5 1.7-1.5 2.9 0 2.4 2.1 4 5 4s5-1.6 5-4c0-1.2-.6-2.2-1.5-2.9.9-.7 1.5-1.7 1.5-2.9 0-2.4-2.1-4-5-4Z',
      key: 'body',
    },
  ],
  ['path', { d: 'M12 8.6V2.6', key: 'neck' }],
  ['path', { d: 'M10.4 2.6h3.2', key: 'pegbox' }],
  ['path', { d: 'M10.4 12.8v5.6M13.6 12.8v5.6', key: 'strings' }],
]);
