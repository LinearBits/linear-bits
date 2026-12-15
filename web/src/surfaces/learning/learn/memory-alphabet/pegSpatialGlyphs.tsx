import { createLucideIcon, type IconNode, type LucideIcon } from 'lucide-react';

function painted(name: string, nodes: IconNode): LucideIcon {
  return createLucideIcon(
    `peg-spatial-${name}`,
    nodes.map(([tag, attributes], index) => [
      tag,
      { stroke: '#354763', strokeWidth: '0.7', ...attributes, key: `${name}-${index}` },
    ]),
  );
}

export const SPATIAL_PEG_GLYPHS = {
  zap: painted('zigzag-bridge', [
    ['ellipse', { cx: '12', cy: '14', rx: '11', ry: '7', fill: '#b8e2e4', stroke: 'none' }],
    [
      'path',
      { d: 'M2 11h4m11 1h5M7 20h6m4-1h5', fill: 'none', stroke: '#8bc6d1', strokeWidth: '0.65' },
    ],
    [
      'path',
      { d: 'M4 7v5m16-5v5M4 18v3m16-3v3', fill: 'none', stroke: '#865b3c', strokeWidth: '1.8' },
    ],
    ['path', { d: 'M2 5.5h20v3l-14 8h14v3H2v-3l14-8H2Z', fill: '#ae713d', stroke: '#805330' }],
    ['path', { d: 'M2 4h20v3L8 15h14v3H2v-3l14-8H2Z', fill: '#efc484', stroke: '#9b6c3d' }],
    [
      'path',
      {
        d: 'M5 4v3m3-3v3m3-3v3m3-3v3m3-3v3m3-3v3M15 8l2 2m-5 0 2 2m-5 0 2 2m-5 0 2 2M5 15v3m3-3v3m3-3v3m3-3v3m3-3v3m3-3v3',
        fill: 'none',
        stroke: '#bf874b',
        strokeWidth: '0.5',
      },
    ],
    [
      'path',
      {
        d: 'M5 1.8h6m6 0h4m-3.5 6.5-5 3m-7.5 1.5h6m6 0h4',
        fill: 'none',
        stroke: '#987143',
        strokeWidth: '0.85',
      },
    ],
    [
      'path',
      {
        d: 'M5 1.5v2.5m6-2.5V4m6-2.5V4m4-2.5V4m-3.5 4v2.5m-5 .5v2.5M5 12.5V15m6-2.5V15m6-2.5V15m4-2.5V15',
        fill: 'none',
        stroke: '#87613c',
        strokeWidth: '0.8',
      },
    ],
    ['path', { d: 'M2.5 6.5h12M2.5 17.5h19', fill: 'none', stroke: '#ffe0a2', strokeWidth: '0.6' }],
  ]),
  atom: painted('atom-model', [
    ['ellipse', { cx: '12', cy: '21', rx: '6', ry: '1.6', fill: '#8b78c7' }],
    ['path', { d: 'M12 20V10', fill: 'none', stroke: '#c7a66b', strokeWidth: '1.6' }],
    [
      'ellipse',
      {
        cx: '12',
        cy: '10',
        rx: '10',
        ry: '3.5',
        fill: 'none',
        stroke: '#68b8cc',
        strokeWidth: '1',
      },
    ],
    [
      'ellipse',
      {
        cx: '12',
        cy: '10',
        rx: '10',
        ry: '3.5',
        transform: 'rotate(60 12 10)',
        fill: 'none',
        stroke: '#9b80cb',
        strokeWidth: '1',
      },
    ],
    [
      'ellipse',
      {
        cx: '12',
        cy: '10',
        rx: '10',
        ry: '3.5',
        transform: 'rotate(-60 12 10)',
        fill: 'none',
        stroke: '#e8a85c',
        strokeWidth: '1',
      },
    ],
    ['circle', { cx: '12', cy: '10', r: '2.2', fill: '#f48b98' }],
    ['circle', { cx: '3', cy: '8.5', r: '1.3', fill: '#6cd1c0' }],
    ['circle', { cx: '16.7', cy: '3.5', r: '1.3', fill: '#ffd173' }],
    ['circle', { cx: '16.5', cy: '17', r: '1.3', fill: '#b79cf0' }],
  ]),
  dna: painted('dna-model', [
    ['ellipse', { cx: '12', cy: '21', rx: '7', ry: '1.6', fill: '#a3b5d2' }],
    ['path', { d: 'M12 20V3', fill: 'none', stroke: '#9aa9bc', strokeWidth: '1.2' }],
    [
      'path',
      {
        d: 'M7 3h10M8 6h8M10 9h4M8 12h8M7 15h10M9 18h6',
        fill: 'none',
        stroke: '#edc260',
        strokeWidth: '1.4',
      },
    ],
    [
      'path',
      { d: 'M7 2c0 5 10 6 10 11 0 3-3 5-5 7', fill: 'none', stroke: '#49b7ad', strokeWidth: '2' },
    ],
    [
      'path',
      { d: 'M17 2c0 5-10 6-10 11 0 3 3 5 5 7', fill: 'none', stroke: '#b580d6', strokeWidth: '2' },
    ],
  ]),
  earth: painted('earth-beach-ball', [
    ['circle', { cx: '12', cy: '12', r: '9.5', fill: '#76cce1', stroke: '#447eac' }],
    [
      'path',
      {
        d: 'm5 5 4 1 1 3-3 1-1 3-3-2m10-7 3 1 1 3 3 2-1 4-3 1-2 5-2-3 1-4-3-3 2-2Z',
        fill: '#89c878',
        stroke: '#599865',
        strokeWidth: '0.45',
      },
    ],
    [
      'path',
      {
        d: 'M12 2.5C6 7 6 17 12 21.5M12 2.5c6 4.5 6 14.5 0 19',
        fill: 'none',
        stroke: '#dcf5ed',
        strokeWidth: '0.65',
      },
    ],
    [
      'ellipse',
      {
        cx: '12',
        cy: '3.5',
        rx: '1.4',
        ry: '0.7',
        fill: '#f8e4a4',
        stroke: '#70969f',
        strokeWidth: '0.4',
      },
    ],
    ['path', { d: 'M5 8c-.7 1.5-1 3-1 4', fill: 'none', stroke: '#e2faff', strokeWidth: '1.2' }],
  ]),
  eclipse: painted('eclipse-viewer', [
    ['path', { d: 'm2 12 1-7 3 2-1 6m17-1-1-7-3 2 1 6', fill: '#d9ad72', stroke: '#967248' }],
    ['path', { d: 'M2 10h7l3 2 3-2h7v9h-7l-3-3-3 3H2Z', fill: '#e8c795', stroke: '#9f7650' }],
    ['rect', { x: '3.7', y: '12', width: '5', height: '4.7', rx: '0.8', fill: '#39496d' }],
    ['rect', { x: '15.3', y: '12', width: '5', height: '4.7', rx: '0.8', fill: '#39496d' }],
    [
      'path',
      { d: 'm4.5 12.8 2.5 3m9.3-3 2.5 3', fill: 'none', stroke: '#7989b2', strokeWidth: '0.6' },
    ],
    ['circle', { cx: '12', cy: '11.7', r: '0.65', fill: '#f4b84c', stroke: 'none' }],
  ]),
  flame: painted('fire-pit', [
    ['ellipse', { cx: '12', cy: '18.5', rx: '10', ry: '4', fill: '#9ba6b2' }],
    ['ellipse', { cx: '12', cy: '17', rx: '8.3', ry: '3', fill: '#5c6475' }],
    ['path', { d: 'm7 18 10-4m-10 0 10 4', fill: 'none', stroke: '#ae774d', strokeWidth: '2' }],
    [
      'path',
      {
        d: 'M12 18C3 17 5 10 8 8c0 3 2 3 2 3-1-5 3-9 3-9 0 6 6 7 6 12 0 3-3 5-7 4Z',
        fill: '#f29645',
        stroke: '#c16a31',
      },
    ],
    ['path', { d: 'M12 18c-5-1-3-6 0-8 0 3 5 5 0 8Z', fill: '#ffdc77', stroke: 'none' }],
    [
      'path',
      {
        d: 'm3.7 18 .5 2.3m4-1.5v2.6m7.3-2.5v2.7m4-3.6-.3 2.2',
        fill: 'none',
        stroke: '#5e7182',
        strokeWidth: '0.7',
      },
    ],
  ]),
  fingerprint: painted('fingerprint-stamp', [
    ['path', { d: 'M7 13V9C1 1 18 1 12 9v4', fill: '#b789c8', stroke: '#675078' }],
    [
      'rect',
      {
        x: '3',
        y: '12',
        width: '13',
        height: '4.5',
        rx: '1.3',
        fill: '#dcba86',
        stroke: '#9b754d',
      },
    ],
    ['path', { d: 'M3 16.5h13v2H3Z', fill: '#526277' }],
    [
      'ellipse',
      {
        cx: '19',
        cy: '18',
        rx: '3.4',
        ry: '4.4',
        fill: '#edf4fb',
        stroke: '#a0a9c0',
        strokeWidth: '0.45',
      },
    ],
    [
      'path',
      {
        d: 'M17 19v-2a2 2 0 0 1 4 0v1m-3 3v-4a1 1 0 0 1 2 0v3m-1-2v4',
        fill: 'none',
        stroke: '#8d70bf',
        strokeWidth: '0.6',
      },
    ],
    ['path', { d: 'M6 5c0-1 1-2 3-2', fill: 'none', stroke: '#ead7f3', strokeWidth: '0.8' }],
  ]),
  handshake: painted('handshake-trophy', [
    ['path', { d: 'M11 13h2v5h-2Z', fill: '#ddb06b' }],
    ['path', { d: 'M6 18h12l2 4H4Z', fill: '#6e86b5' }],
    ['path', { d: 'm2 8 4-5 5 3 3-1 8 4-4 7-4-1-3 1-5-4Z', fill: '#eac378', stroke: '#a37a3d' }],
    ['path', { d: 'm6 3 3 3-4 6-3-4Zm12 3 4 3-4 7-3-2Z', fill: '#c2914e', stroke: '#a37a3d' }],
    [
      'path',
      {
        d: 'm11 6-3 3 1.5 1.5L12 9l5 4m-6-1 3 3m-5-1 2 2',
        fill: 'none',
        stroke: '#a37a3d',
        strokeWidth: '0.8',
      },
    ],
    [
      'rect',
      { x: '9', y: '19', width: '6', height: '1.7', rx: '0.3', fill: '#f3d792', stroke: 'none' },
    ],
  ]),
  infinity: painted('infinity-scarf', [
    [
      'path',
      {
        d: 'M12 9C4-1-2 10 4 17c4 5 9-3 12-7 3-4 6 1 4 4-2 3-6-2-8-5Z',
        fill: 'none',
        stroke: '#795092',
        strokeWidth: '5',
      },
    ],
    [
      'path',
      {
        d: 'M12 9C4-1-2 10 4 17c4 5 9-3 12-7 3-4 6 1 4 4-2 3-6-2-8-5Z',
        fill: 'none',
        stroke: '#bd91d6',
        strokeWidth: '3.7',
      },
    ],
    [
      'path',
      {
        d: 'm3 8 3 1m-3 3 3-.3m-.8 4.3 2-1.8m3-6 2-2m3 5 2 2m2-4 2 1',
        fill: 'none',
        stroke: '#edc8ed',
        strokeWidth: '0.75',
      },
    ],
    ['path', { d: 'm10.5 11.5 3 2.5', fill: 'none', stroke: '#795092', strokeWidth: '0.7' }],
  ]),
  moon: painted('moon-lamp', [
    ['ellipse', { cx: '12', cy: '21', rx: '7', ry: '1.6', fill: '#b992ca', stroke: '#7c6499' }],
    ['path', { d: 'M12 20v-5', fill: 'none', stroke: '#c19861', strokeWidth: '1.5' }],
    [
      'path',
      {
        d: 'M16 2C5-1 1 11 8 16c4 3 10 1 12-3C11 15 8 6 16 2Z',
        fill: '#ffdc81',
        stroke: '#bc9442',
      },
    ],
    ['path', { d: 'M8 5c-4 4-2 8 1 10', fill: 'none', stroke: '#fff4bc', strokeWidth: '1.1' }],
    ['path', { d: 'M17 21h3c3 0 0-4 2-4', fill: 'none', stroke: '#7c6499', strokeWidth: '0.65' }],
    ['circle', { cx: '12', cy: '20.5', r: '0.65', fill: '#fff4bd', stroke: 'none' }],
  ]),
  navigation: painted('north-signpost', [
    ['path', { d: 'M10.5 3h3v19h-3Z', fill: '#c79259', stroke: '#8f633e' }],
    ['path', { d: 'M3 4h13l5 4-5 4H3Z', fill: '#80c7bb', stroke: '#4e8c80' }],
    ['path', { d: 'M7 9V6l3 3V6', fill: 'none', stroke: '#f2fff5', strokeWidth: '0.9' }],
    ['path', { d: 'M5 15h10l-3 4H5l-3-2Z', fill: '#e2b677', stroke: '#9d743e' }],
    ['path', { d: 'M8 22h9', fill: 'none', stroke: '#82ad80', strokeWidth: '1.3' }],
    ['circle', { cx: '12', cy: '8', r: '0.5', fill: '#4e8c80', stroke: 'none' }],
  ]),
  orbit: painted('orrery', [
    ['ellipse', { cx: '12', cy: '21', rx: '6.5', ry: '1.7', fill: '#9c7eba' }],
    ['path', { d: 'M12 20V7', fill: 'none', stroke: '#b68b48', strokeWidth: '1.7' }],
    [
      'ellipse',
      {
        cx: '12',
        cy: '12',
        rx: '10',
        ry: '4',
        fill: 'none',
        stroke: '#ccac69',
        strokeWidth: '0.8',
      },
    ],
    [
      'ellipse',
      {
        cx: '12',
        cy: '12',
        rx: '6.3',
        ry: '2.5',
        fill: 'none',
        stroke: '#ccac69',
        strokeWidth: '0.8',
      },
    ],
    ['path', { d: 'm3 12 9 3 6-4m-6 3 6-7', fill: 'none', stroke: '#8d744e', strokeWidth: '0.7' }],
    ['circle', { cx: '12', cy: '7', r: '3.4', fill: '#ffd26c', stroke: '#bd923f' }],
    ['circle', { cx: '3', cy: '11', r: '1.8', fill: '#bda0e6' }],
    ['circle', { cx: '18.5', cy: '7', r: '2.1', fill: '#79cbbb' }],
    ['circle', { cx: '18', cy: '13', r: '1.4', fill: '#ef8e95' }],
    ['path', { d: 'M10.5 5.5h.1', fill: 'none', stroke: '#fff2be', strokeWidth: '1.2' }],
  ]),
  quote: painted('quotation-bookends', [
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
  'qr-code': painted('qr-luggage-tag', [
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
  question: painted('quiz-buzzer', [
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
  snowflake: painted('snowflake-ornament', [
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
  tornado: painted('tornado-bottle', [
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
  yen: painted('yen-coin', [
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
  x: painted('crossed-skis', [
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
  scan: painted('xray-film', [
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
  box: painted('x-braced-crate', [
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
  bed: painted('zebra-print-bed', [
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
  zoom: painted('zoom-lens', [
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
