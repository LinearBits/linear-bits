import { createLucideIcon, type IconNode, type LucideIcon } from 'lucide-react';

type Node = IconNode[number];

const shape = (d: string, fill: string, stroke = '#344765'): Node => [
  'path',
  { d, fill, stroke, strokeWidth: '0.9' },
];
const detail = (d: string, stroke = '#344765', width = 0.9): Node => [
  'path',
  { d, fill: 'none', stroke, strokeWidth: String(width) },
];
const circle = (cx: number, cy: number, r: number, fill: string, stroke = '#344765'): Node => [
  'circle',
  { cx: String(cx), cy: String(cy), r: String(r), fill, stroke, strokeWidth: '0.9' },
];
const ellipse = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  stroke = '#344765',
): Node => [
  'ellipse',
  {
    cx: String(cx),
    cy: String(cy),
    rx: String(rx),
    ry: String(ry),
    fill,
    stroke,
    strokeWidth: '0.9',
  },
];
function icon(name: string, nodes: IconNode): LucideIcon {
  return createLucideIcon(
    `peg-tangible-${name}`,
    nodes.map(([tag, attributes], index) => [tag, { ...attributes, key: `${name}-${index}` }]),
  );
}

export const TANGIBLE_PEG_GLYPHS = {
  sun: icon('sun-clock', [
    shape(
      'm12 1 2 4 4-2 .2 4.7L23 8l-3 4 3 4-4.8.3L18 21l-4-2-2 4-2-4-4 2-.2-4.7L1 16l3-4-3-4 4.8-.3L6 3l4 2Z',
      '#ffd16a',
      '#b37c34',
    ),
    circle(12, 12, 7, '#fff9df', '#b37c34'),
    detail('M12 6v1m6 5h-1m-5 6v-1m-6-5h1', '#b37c34'),
    detail('M12 8v4l3 2', '#344765', 1.3),
    circle(12, 12, 0.7, '#fa7d6e', 'none'),
  ]),
  triangle: icon('triangle-instrument', [
    detail('M10 1v5', '#b5794e', 1.2),
    detail('m6 18-3 0 7-13 7 13H9', '#536a80', 2.7),
    detail('m6 18-3 0 7-13 7 13H9', '#c5e6f3', 1.1),
    detail('m18 9 4 11', '#536a80', 1.7),
    shape('m17.3 6.8 1.5-.6 1.7 4.5-1.5.6Z', '#ba8557'),
    detail('M10 3c-2 0-2 3 0 3s2-3 0-3', '#b5794e', 0.8),
  ]),
  square: icon('square-floor-tile', [
    shape('M3 3h18v15l-3 3H3Z', '#7d94c5'),
    shape('M3 3h15v15H3Z', '#a9c7ed'),
    detail('m18 3 3 0m-3 15 3 0M18 3v15l-3 3'),
    shape('M6 6h9v9H6Z', '#d2e7f4', '#6f92bd'),
    detail('m8 9 3-2m-3 5 5-3', '#f4fcff', 1.3),
  ]),
  hexagon: icon('hive-box', [
    shape('m3 3 18 0v17H3Z', '#b67c46', '#6e4d37'),
    shape('M5 5h14v13H5Z', '#f5c75d', '#6e4d37'),
    ...(
      [
        [8, 8],
        [14, 8],
        [11, 13],
      ] as const
    ).map(([x, y]) =>
      shape(`m${x} ${y - 3} 2.6 1.5v3L${x} ${y + 3}l-2.6-1.5v-3Z`, '#ffe594', '#b58133'),
    ),
    detail('M3 6h2m14 0h2M3 17h2m14 0h2M6 21h12', '#6e4d37'),
    circle(12, 19, 0.7, '#6e4d37', 'none'),
  ]),
  star: icon('star-badge', [
    shape('m8 13-2 9 6-3 6 3-2-9Z', '#ef839c', '#ad4a70'),
    shape('m12 2 3 6 6.6 1-4.8 4.7 1.2 6.6-6-3.1-6 3.1 1.2-6.6L2.4 9 9 8Z', '#ffce68', '#ac7a31'),
    shape(
      'm12 6 1.6 3.6 4 .6-2.9 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.9-2.7 4-.6Z',
      '#ffedaa',
      '#dba748',
    ),
    circle(12, 11.7, 1, '#df9a3d', 'none'),
  ]),
  pentagon: icon('pentagon-tile', [
    shape('m12 2 9 7v3l-3.5 10h-11L3 12V9Z', '#7c82bc'),
    shape('m12 2 9 7-3.5 10h-11L3 9Z', '#c4b6f1'),
    shape('m12 6 5 4-2 6H9l-2-6Z', '#e4dcfb', '#9284c5'),
    detail('M6.5 19v3m11-3v3M3 9v3m18-3v3'),
  ]),
  cloud: icon('cloud-cushion', [
    shape('M5 19c-5-1-5-8 0-9-1-6 7-9 10-4 5-2 8 2 6 6 4 4 0 8-4 7Z', '#b5dbed', '#507b9b'),
    detail(
      'M5 17c-3-1-3-4 0-5l2-.5-.2-2c0-3 4-4 6-1l1.2 1.5 2-1c3-1 4 1 2.5 3l-.8 1.5 1.5 1c2 2 0 3-2 3Z',
      '#79adca',
      0.8,
    ),
    detail('m7 16 1 2m3-2 1 2m3-2 1 2', '#eaf7ff', 0.9),
  ]),
  rainbow: icon('rainbow-stacking-toy', [
    shape('M2 20h20v2H2Z', '#be8953', '#7a573b'),
    ...['#ed7383', '#f4a056', '#f0cf62', '#76bf89', '#66baca', '#7495da', '#a18aca'].map(
      (color, index) => {
        const radius = 9.5 - index * 1.25;
        return detail(
          `M${12 - radius} 19.2v-2a${radius} ${radius} 0 0 1 ${radius * 2} 0v2`,
          color,
          1.5,
        );
      },
    ),
    detail('M2 20h20', '#7a573b', 0.7),
  ]),
  waves: icon('seven-seas-snow-globe', [
    circle(12, 10.5, 8.5, '#d9f4fb', '#618aa5'),
    shape('M4 13c2-2 4 1 6-1s4 1 6-1 3 0 4 1c-1 5-5 7-8 7s-7-2-8-6Z', '#8fd8eb', 'none'),
    ...(
      [
        [7, 8],
        [12, 8],
        [17, 8],
        [6, 12],
        [10, 14],
        [14, 12],
        [18, 14],
      ] as const
    ).map(([x, y]) => detail(`m${x - 1.1} ${y}q1.1-1.5 2.2 0`, '#3788b2', 0.9)),
    detail('M6 7q1-3 4-3', '#fff', 1.3),
    shape('M7 18h10l3 4H4Z', '#ba91df', '#6c5399'),
    detail('M8 20h8', '#eedcfc', 1.3),
  ]),
  octagon: icon('stop-sign', [
    shape('M11 12h2v10h-2Z', '#a2b8c9', '#597388'),
    shape('m8 1 8 0 5 5v8l-5 5H8l-5-5V6Z', '#ed777a', '#a74355'),
    detail('m8.6 3 6.8 0L19 6.6v6.8L15.4 17H8.6L5 13.4V6.6Z', '#fff0e8', 0.8),
    detail(
      'M8.2 8H6.4v2h1.8v2H6.4m2.8-4h2m-1-0v4m2.5-4h1.8v4h-1.8Zm3.3 4V8h1.8v2h-1.8',
      '#fff8f0',
      0.65,
    ),
    detail('M8 22h8', '#597388', 1.1),
  ]),
  compass: icon('handheld-compass', [
    circle(12, 2.5, 1.8, '#f7d779', '#967046'),
    circle(12, 13, 9, '#deb36f', '#967046'),
    circle(12, 13, 7.5, '#f4fcf5', '#967046'),
    detail(
      'M12 6.5v1m4.6.9-.7.7m2.6 3.9h-1m-.9 4.6-.7-.7M12 19.5v-1m-4.6-.9.7-.7M5.5 13h1m.9-4.6.7.7',
      '#698a9b',
      1,
    ),
    shape('m15 8-2 6-4 4 2-6Z', '#a1cfe3', '#567b99'),
    shape('m15 8-2 6-2-2Z', '#ef7d83', '#ae5367'),
    circle(12, 13, 0.7, '#344765', 'none'),
  ]),
  ghost: icon('ghost-costume', [
    detail('M11 4c-2-3 3-4 3-1q0 1-2 2v1l8 4H4l8-4', '#a57c51', 1.1),
    shape('M8 7q4-3 8 0l4 15-4-2-4 2-4-2-4 2Z', '#f7f6ff', '#8897c1'),
    ellipse(10, 11, 1, 1.5, '#536081', 'none'),
    ellipse(14, 11, 1, 1.5, '#536081', 'none'),
    detail('M8 16 7 20m9-4 1 4m-5-5v5', '#c5cde5', 0.9),
    detail('m8 19 1 1m6-1 1 1', '#8897c1', 0.6),
  ]),
  dragon: icon('dragon-puppet', [
    shape('M7 15h9l1 7H6Z', '#ad8cd8', '#675490'),
    detail('M9 16v6m5-6v6', '#ddc7f4'),
    shape('m7 12-5 2 1-7 5 2 2-6 4 4 3-3 2 4 3 1v4l-6 2-2 3H8Z', '#77c9a0', '#376f62'),
    shape('m10 4 1-3 3 3m2 1 2-3 1 4', '#ffce79', '#9b7a46'),
    detail('M16 11h6m-2 0-1 2m-3 0 1 1M4 9l3 3-4 2', '#376f62', 0.8),
    circle(16, 8, 1, '#fff7de'),
    circle(16.2, 8, 0.4, '#344765', 'none'),
    circle(21, 9, 0.4, '#376f62', 'none'),
    detail('M8 16h8', '#675490', 1.2),
  ]),
  dinosaur: icon('dinosaur-toy', [
    shape('M3 16q3 0 5-4l1-7q0-3 4-3h5q3 0 3 3v3h-7v4q5 0 4 7H8q-4 0-5-3Z', '#7dcc9b', '#397b61'),
    shape('m9 5-3 1 2 2-3 1 2 2-3 1 3 2', '#efb766', '#a07b43'),
    shape('M9 17h3v4H8Zm6 0h3l1 4h-4Z', '#71b88f', '#397b61'),
    detail('M14 6h7m-7 7 3 1m-1 0v1M10 9v6m-1-5 2 0m-2 2 2 0m-2 2 2 0', '#397b61', 0.7),
    circle(16, 4, 0.7, '#344765', 'none'),
    circle(10, 16, 0.6, '#f6d079', 'none'),
    circle(13, 15, 0.8, '#f6d079', 'none'),
  ]),
  mermaid: icon('mermaid-figurine', [
    shape('M5 20h14l2 3H3Z', '#b4a0d8', '#776494'),
    shape('M8 8V5q0-4 4-4t4 4v5Z', '#eaa475', '#a76a54'),
    circle(12, 5, 2.5, '#f9d1ac', '#b98263'),
    shape('m10 8-2 6h8l-2-6Z', '#f9d1ac', '#b98263'),
    detail('m9 10-4 3m10-3 4 3', '#b98263', 1.2),
    shape('M8 13h8q0 5-5 5l2 3-4-1-2 1 1-4q6 0 0-4Z', '#6ac4b8', '#39877f'),
    shape('M9 10q1-2 3 0 2-2 3 0l-3 2Z', '#b994df', '#78609e'),
    detail('m12 15 1 1m-2 0 1 1M7 21h10', '#39877f', 0.65),
    circle(11, 5, 0.3, '#344765', 'none'),
    circle(13, 5, 0.3, '#344765', 'none'),
  ]),
  ufo: icon('ufo-spring-toy', [
    shape('M6 20h12l3 3H3Z', '#ab8bdb', '#6b5497'),
    detail('M12 12c-7 2 7 3 0 5s7 3 0 4', '#697c91', 1.4),
    shape('M7 9V7a5 5 0 0 1 10 0v2Z', '#a0deeb', '#4f89a3'),
    ellipse(12, 10, 10, 3, '#b8c3ef', '#65709e'),
    shape('M2 10q10 4 20 0l-4 4H6Z', '#879bda', '#65709e'),
    ...[6, 12, 18].map((x) => circle(x, 10, 0.8, '#fff0a1', '#b58e45')),
    detail('M10 4q2-1 4 0', '#efffff', 1.1),
  ]),
  unicorn: icon('unicorn-rocking-horse', [
    shape('M3 19q9 5 18 0v2q-9 5-18 0Z', '#d7a26c', '#8d6349'),
    detail('m8 15-1 6m9-6 1 6', '#8d6349', 1.5),
    shape('M5 15V9q-2 0-3 4 0-8 5-6l6 1 1-4 4-1 4 5-2 3-4-1v6Z', '#f4e6fc', '#9576b2'),
    shape('m17 3 2-2 1 5Z', '#ffcf79', '#bc9251'),
    shape('M15 4q-4-2-4 4l2 2 2-6Z', '#b48add', '#8460a5'),
    shape('m7 9 5 0-1 4H7Z', '#ea95ad', '#b66583'),
    detail('M18 7h.1', '#344765', 1.5),
    detail('m5 15-1 4m12-3 2 3', '#9576b2', 1.6),
  ]),
  vampire: icon('vampire-mask', [
    detail('M5 6C0 4 0 17 5 18m14-12c5-2 5 11 0 12', '#8f688b', 1.4),
    shape('M4 6q8-9 16 0v8q-2 7-8 8-6-1-8-8Z', '#e4d8ed', '#8f688b'),
    shape('M4 9V5q8-8 16 0v4l-4-5-4 5-4-5Z', '#5b557c', '#423c61'),
    shape('m6 11 4-1-1 3H6Zm12 0-4-1 1 3h3Z', '#3e405e', '#8f688b'),
    detail('m12 12-1 3h2', '#a590b4', 0.8),
    shape('M8 17h8l-4 3Z', '#c56385', '#8f496a'),
    shape('M8 17h2l-1 3Zm6 0h2l-1 3Z', '#fffbea', '#8f688b'),
  ]),
  zombie: icon('zombie-doll', [
    shape('m8 11-6 3 1 3 5-2-2 6 4 1 2-5 2 5 4-1-2-6 5 2 1-3-6-3Z', '#be9cce', '#7c608e'),
    shape('M7 11h10l-1 6H8Z', '#e5b977', '#9b7848'),
    shape('M7 3q5-3 10 0v7l-3 3h-4l-3-3Z', '#a6ca99', '#607d63'),
    detail('m8 3 1-2 2 1 2-1 2 1 2-1', '#607d63', 1),
    circle(10, 6, 1.2, '#ecdbba', '#607d63'),
    detail(
      'm9.5 5.5 1 1m0-1-1 1m4-1 2 2m0-2-2 2M10 10h5m-4-1v2m2-2v2M9 15h6m-4-1v2m2-2v2',
      '#607d63',
      0.7,
    ),
    detail('m4 15-1 1m16-1 1 1m-12 4 1 1m6-1 1 1', '#7c608e', 0.8),
  ]),
} as const satisfies Readonly<Record<string, LucideIcon>>;
