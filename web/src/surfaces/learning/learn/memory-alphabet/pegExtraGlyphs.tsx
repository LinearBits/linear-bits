import {
  BananaIcon,
  BotIcon,
  MailIcon,
  createLucideIcon,
  type IconNode,
  type LucideIcon,
} from 'lucide-react';

type Node = IconNode[number];
const path = (d: string): Node => ['path', { d }];
const line = (d: string): Node => ['path', { d, fill: 'none' }];
const circle = (cx: number, cy: number, r: number): Node => [
  'circle',
  { cx: String(cx), cy: String(cy), r: String(r) },
];
const ellipse = (cx: number, cy: number, rx: number, ry: number): Node => [
  'ellipse',
  { cx: String(cx), cy: String(cy), rx: String(rx), ry: String(ry) },
];
const rect = (x: number, y: number, width: number, height: number, rx = 0): Node => [
  'rect',
  { x: String(x), y: String(y), width: String(width), height: String(height), rx: String(rx) },
];
function icon(name: string, nodes: IconNode): LucideIcon {
  return createLucideIcon(
    `peg-${name}`,
    nodes.map(([tag, attributes], index) => [tag, { ...attributes, key: `${name}-${index}` }]),
  );
}

export const EXTRA_PEG_GLYPHS = {
  'hula-hoop': icon('hula-hoop', [
    ellipse(12, 12, 9, 8),
    ellipse(12, 12, 6.5, 5.5),
    line('m5 6 2 2m10-2-2 2m-10 10 2-2m10 2-2-2'),
  ]),
  bagel: icon('bagel', [
    path('M3 12C2 5 8 3 12 3s10 2 9 9c1 6-4 9-9 9S2 18 3 12Z'),
    ellipse(12, 11, 3, 2.5),
    line('m6 8 1 1m9-2 1 1m-9 9 1 1m7-2 1 1m-5-12 1 1'),
  ]),
  lighthouse: icon('lighthouse', [
    path('m7 21 2-13h6l2 13Z'),
    rect(8, 5, 8, 4),
    path('m7 5 5-3 5 3Z'),
    line('M5 21h14M9 14h6M10 18h4M2 7h3m14 0h3'),
  ]),
  unicycle: icon('unicycle', [
    circle(12, 16, 5),
    line('M12 16V5m-4 0h8M12 16l-4 2m4-2 4-2m-10 4h3m6-4h3'),
  ]),
  chopsticks: icon('chopsticks', [
    path('m5 3 3-1 6 19-1 1Z'),
    path('m18 2 3 1-8 19-1-1Z'),
    line('m6 6 3-1m9 0 2 1'),
  ]),
  'chess-rooks': icon('chess-rooks', [
    path('M2 4h2v2h2V4h2v2h2V4h2v5l-2 2v6H4v-6L2 9Z'),
    path('M14 7h2v2h2V7h2v2h2V7v5l-2 2v6h-6v-6l-2-2V7Z'),
    rect(3, 17, 8, 3),
    rect(13, 20, 9, 2),
  ]),
  tricycle: icon('tricycle', [
    circle(17, 15, 5),
    circle(4, 18, 2),
    circle(10, 20, 2),
    line('M17 15 14 5h-3m3 4H8v6l9 0m-9 0-4 3m4-3 2 5'),
  ]),
  trident: icon('trident', [path('M11 21V11H7L4 8V3L7 6v2h4V2l2 3v3h4V6l3-3v5l-3 3h-4v10Z')]),
  table: icon('table', [
    path('m3 6 13-3 5 5-13 3Z'),
    path('M3 7v11h2V8ZM8 11v11h2V11ZM19 8v12h2V8ZM14 5v12h2V5Z'),
  ]),
  quadcopter: icon('quadcopter', [
    line('m6 6 12 12M6 18 18 6'),
    rect(9, 9, 6, 6, 2),
    circle(5, 5, 3),
    circle(19, 5, 3),
    circle(5, 19, 3),
    circle(19, 19, 3),
  ]),
  starfish: icon('starfish', [
    path('m12 2 3 6 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1Z'),
    circle(10, 12, 0.5),
    circle(14, 12, 0.5),
    line('M10 15q2 2 4 0'),
  ]),
  'toe-sock': icon('toe-sock', [
    path(
      'M8 22v-4q-5-2-5-6V4q0-3 3-3t3 3v1q0-2 2-2t2 2v2q0-2 2-2t2 2v2q0-2 2-2t2 2v2q0-2 1-2t1 2v3q-1 5-8 5v4Z',
    ),
    line('M9 5v5m4-3v4m4-2v3m4-1v2M8 19h7'),
  ]),
  'hex-nut': icon('hex-nut', [
    path('m7 3 10 0 5 9-5 9H7l-5-9Z'),
    circle(12, 12, 4),
    line('m7 3 2 4m8-4-2 4M2 12h5m10 0h5M7 21l2-4m8 4-2-4'),
  ]),
  'egg-carton': icon('egg-carton', [
    rect(2, 3, 20, 18, 3),
    ...[7, 16].flatMap((y) => [6, 12, 18].map((x) => ellipse(x, y, 2, 3))),
  ]),
  'hockey-stick': icon('hockey-stick', [path('M3 3h18l-1 3L8 22H5L17 6H3Z'), line('M6 3v3m3-3v3')]),
  'week-pillbox': icon('week-pillbox', [
    rect(1, 7, 22, 10, 2),
    ...Array.from({ length: 7 }, (_, i) => rect(2 + i * 3, 8, 2.5, 8, 0.5)),
  ]),
  spider: icon('spider', [
    line(
      'm9 9-4-2-2-4m6 8L3 9l-1 3m7 1-5 2-2 3m7-3-3 4v3m9-13 4-2 2-4m-6 8 6-2 1 3m-7 1 5 2 2 3m-7-3 3 4v3',
    ),
    ellipse(12, 13, 4, 5),
    circle(12, 7, 3),
    circle(11, 6, 0.4),
    circle(13, 6, 0.4),
  ]),
  'roller-skate': icon('roller-skate', [
    path('M4 3h8v8l6 2q4 0 4 4H3V9Z'),
    circle(6, 21, 2),
    circle(17, 21, 2),
    line('M3 18h18M8 7h4m-4 3h4m0 3h3'),
  ]),
  porcupine: icon('porcupine', [
    path('m2 16 2-6 1-6 3 3 1-5 3 4 3-4 1 5 4-1-1 6 3 4-5 3H5Z'),
    path('M11 18q1-8 6-5l5 4-3 3h-8Z'),
    circle(17, 16, 0.5),
    line('M6 19v2m8-1v2'),
  ]),
  'chocolate-box': icon('chocolate-box', [
    rect(2, 2, 20, 20, 2),
    ...[6, 12, 18].flatMap((y) => [6, 12, 18].map((x) => rect(x - 2, y - 2, 4, 4, 1))),
  ]),
  astronaut: icon('astronaut', [
    circle(12, 6, 4),
    rect(9, 4, 6, 4, 2),
    rect(7, 10, 10, 8, 2),
    path('M7 11 3 15l2 2 3-3m9-3 4 4-2 2-3-3M8 18l-1 4h4l1-4 1 4h4l-1-4'),
    rect(10, 12, 4, 3, 1),
  ]),
  avocado: icon('avocado', [
    path('M8 5q4-7 8 0l5 9q2 8-9 8T3 14Z'),
    path('M9 6q3-5 6 0l4 9q1 5-7 5t-7-5Z'),
    circle(12, 14, 3.5),
  ]),
  banana: BananaIcon,
  boomerang: icon('boomerang', [path('m3 3 9 5 9-5 1 3-10 12L2 6Z'), line('m6 7 6 7 6-7')]),
  cactus: icon('cactus', [
    path(
      'M10 19V5a2 2 0 0 1 4 0v8h3V8a2 2 0 0 1 4 0v7q0 2-3 2h-4v2ZM10 14H6q-3 0-3-3V8a2 2 0 0 1 4 0v3h3',
    ),
    path('M7 19h10l-1 4H8Z'),
  ]),
  crocodile: icon('crocodile', [
    path('m2 17 4-6 4 1 2-4 3 3 6-1 2 3-5 3H9l-3 4Zm5-1 1 5m7-5 2 5'),
    line('M17 14h5m-3-1v2m-3-1v1'),
    circle(16, 11, 0.5),
  ]),
  dragon: icon('dragon', [
    path('M11 9 3 3l2 10 4-1-1 6-5 1 5 3 7-4 2-7 5-2-4-4-4 1Z'),
    line('m16 5-1-3m4 5 2-1M10 16l4 4m-4-9-4-4'),
    circle(18, 8, 0.4),
  ]),
  dinosaur: icon('dinosaur', [
    path('M2 16q5 0 6-4l3-2V5q0-3 4-3h6v6h-6v6q2 5-4 5H8l-3-1Z'),
    path('M8 18v4h3v-4m3-1 2 5h3l-3-6'),
    line('M15 11h4'),
    circle(18, 5, 0.5),
  ]),
  elephant: icon('elephant', [
    path('M3 16V9q0-6 9-6t9 6v7q0 5-4 5v-4q2 1 2-2v-3h-4v9h-3v-6H8v6H5v-6Z'),
    ellipse(13, 9, 4, 5),
    circle(18, 8, 0.5),
    line('M3 10 1 13'),
  ]),
  envelope: MailIcon,
  frog: icon('frog', [
    circle(7, 7, 4),
    circle(17, 7, 4),
    ellipse(12, 14, 8, 6),
    circle(7, 7, 1),
    circle(17, 7, 1),
    line('M8 15q4 4 8 0m-10 4-4 3m16-3 4 3'),
  ]),
  fireworks: icon('fireworks', [
    path('m12 7 2 3 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1Z'),
    line('M12 2v3m7-1-2 2m5 5h-3M5 4l2 2M2 11h3m-1 9 3-3m13 3-3-3M12 20v3'),
  ]),
  gorilla: icon('gorilla', [
    path('M4 20q-3-10 4-11V6q4-7 8 0v3q7 1 4 11l-4-1H8Z'),
    ellipse(12, 12, 5, 6),
    ellipse(12, 9, 4, 3),
    line('M10 9h1m2 0h1m-4 5h4M7 13l-2 7m12-7 2 7'),
  ]),
  'gumball-machine': icon('gumball-machine', [
    circle(12, 8, 6),
    path('M8 14h8l3 8H5Z'),
    circle(9, 6, 1.2),
    circle(13, 5, 1.2),
    circle(15, 8, 1.2),
    circle(10, 10, 1.2),
    circle(13, 11, 1.2),
    line('M10 17h4m-3 3h2'),
  ]),
  hedgehog: icon('hedgehog', [
    path('m2 16 1-5 3 1V6l4 2 3-5 2 5 4-2-1 6 4 4-5 4H6Z'),
    path('M12 19q0-7 5-6l5 4-4 3Z'),
    circle(17, 16, 0.4),
  ]),
  'hot-air-balloon': icon('hot-air-balloon', [
    path('M5 3q7-4 14 0c5 6-1 11-7 13C6 14 0 9 5 3Z'),
    line('M10 2q-6 7 2 14m2-14q6 7-2 14M8 14l2 5m6-5-2 5'),
    rect(9, 19, 6, 4, 1),
  ]),
  'ice-cube': icon('ice-cube', [
    path('m3 7 9-5 9 5v11l-9 4-9-4Z'),
    line('m3 7 9 5 9-5M12 12v10M6 10v6l3 1m6-3 3-1'),
  ]),
  iguana: icon('iguana', [
    path('M2 20q5-2 5-7l3-2 2-6 3-2 6 3-1 4-5 1-3 6Z'),
    line('m9 14 2 6 3 1m-1-10 5 3 3-1M8 11l-1-3m3 2V6'),
    circle(18, 6, 0.5),
  ]),
  jester: icon('jester', [
    path('M5 12 2 4l6 3 4-5 4 5 6-3-3 8Z'),
    circle(2, 4, 1),
    circle(12, 2, 1),
    circle(22, 4, 1),
    path('M6 12h12v4q0 6-6 6t-6-6Z'),
    line('M9 15h1m4 0h1m-6 3q3 3 6 0'),
  ]),
  jukebox: icon('jukebox', [
    path('M3 22V11a9 9 0 0 1 18 0v11Z'),
    path('M6 12v-1a6 6 0 0 1 12 0v1Z'),
    rect(7, 15, 10, 5, 1),
    line('M10 15v5m4-5v5M5 22V12m14 10V12'),
  ]),
  kangaroo: icon('kangaroo', [
    path('m2 21 6-8 3-1 2-7-1-4 3 3 3-3-1 5 5 2-2 3h-5l1 6-3 3h6v2h-9l1-5Z'),
    line('m14 12 5 2m-8 1q3 3 5 0'),
    circle(17, 7, 0.4),
  ]),
  koala: icon('koala', [
    circle(5, 6, 4),
    circle(19, 6, 4),
    ellipse(12, 11, 8, 8),
    ellipse(12, 11, 2, 3),
    circle(8, 9, 0.6),
    circle(16, 9, 0.6),
    line('M9 16q3 2 6 0'),
  ]),
  lion: icon('lion', [
    path('m12 1 4 2 4 1 1 4 2 4-2 4-1 4-4 1-4 2-4-2-4-1-1-4-2-4 2-4 1-4 4-1Z'),
    ellipse(12, 12, 6, 7),
    circle(9, 10, 0.5),
    circle(15, 10, 0.5),
    path('m10 13 2 2 2-2Z'),
    line('M12 15v3m-2-1 2 1 2-1'),
  ]),
  'lava-lamp': icon('lava-lamp', [
    path('M9 2h6l3 15-3 3H9l-3-3Z'),
    path('m9 20-1 3h8l-1-3Z'),
    ellipse(11, 7, 1.5, 3),
    ellipse(13, 15, 2.5, 2),
  ]),
  mushroom: icon('mushroom', [
    path('M2 13a10 10 0 0 1 20 0Z'),
    path('M9 13h6l1 9H8Z'),
    circle(8, 9, 1.5),
    circle(15, 8, 2),
  ]),
  mermaid: icon('mermaid', [
    path('M7 11Q2 8 6 3t9 0v8Z'),
    circle(10, 6, 3),
    path('M7 10h6l2 9 7-3-2 6-5-1q-9 2-8-11Z'),
    line('M7 13h7m-2 4 3 2m-8-7-4 4m10-4 4 3'),
  ]),
  noodles: icon('noodles', [
    path('M2 12h20q-1 10-10 10T2 12Z'),
    line('m5 2 3 10m10-10-4 10M10 5q-3 3 0 4t0 5m4-8q-3 3 0 4m-8 8h12'),
  ]),
  narwhal: icon('narwhal', [
    path('M3 11q2-7 10-5l4 5 5-3-2 6 2 5-6-3Q3 23 2 14Z'),
    path('m5 8-3-7 6 6Z'),
    line('m8 14 3 3'),
    circle(6, 11, 0.6),
  ]),
  ostrich: icon('ostrich', [
    ellipse(9, 13, 6, 4),
    path('M13 13V5q0-3 4-3h3v4h-4v9Z'),
    path('m20 3 3 2-3 1Z'),
    line('M7 17v5H4m7-5v5h3'),
    circle(18, 4, 0.3),
  ]),
  onion: icon('onion', [
    path('M10 7 8 2l4 2 4-2-2 5q9 5 7 10t-9 5-9-5 7-10Z'),
    line('M10 8q-7 10 2 14m2-14q7 10-2 14M12 8v14'),
  ]),
  penguin: icon('penguin', [
    path('M7 6q5-8 10 0l4 11-4-2 1 6H6l1-6-4 2Z'),
    ellipse(12, 14, 4, 6),
    circle(10, 6, 0.5),
    circle(14, 6, 0.5),
    path('m10 8 2 2 2-2ZM6 21l-2 2h6m8-2 2 2h-6'),
  ]),
  parachute: icon('parachute', [
    path('M2 11a10 9 0 0 1 20 0q-3-3-5 0-5-3-10 0-2-3-5 0Z'),
    line('M7 11q0-9 5-9t5 9M2 11l9 9m11-9-9 9M7 11l4 9m6-9-4 9'),
    rect(10, 20, 4, 3, 1),
  ]),
  quilt: icon('quilt', [
    rect(3, 2, 18, 20, 1),
    line('M3 8h18M3 15h18M9 2v20m6-20v20'),
    path('m5 4 2 2-2 1Zm6 6 2 2-2 1Zm6 7 2 2-2 1Z'),
  ]),
  quail: icon('quail', [
    path('M3 14q2-4 8-3V7a4 4 0 0 1 8 0l3 2-4 2q2 10-8 9Z'),
    line('M14 3q-4-4-6 0M8 14q3 4 6 0M9 20v3m5-3v3'),
    circle(16, 7, 0.5),
  ]),
  robot: BotIcon,
  raccoon: icon('raccoon', [
    path('M4 9 2 2l7 3h6l7-3-2 7v7l-8 6-8-6Z'),
    path('m4 10 5-2 3 3 3-3 5 2-3 5-5-2-5 2Z'),
    circle(8, 11, 0.7),
    circle(16, 11, 0.7),
    path('m10 17 2 2 2-2Z'),
  ]),
  submarine: icon('submarine', [
    rect(2, 9, 18, 11, 5),
    path('M10 9V3h6v3h-3v3Z'),
    circle(7, 14, 2),
    circle(14, 14, 2),
    line('M20 14h3m0-4v8'),
  ]),
  saxophone: icon('saxophone', [
    path('M9 2h6v3h-3l3 9q3 5-1 8H7q-6-4-1-9l3-1 1 4q-4 0-2 3h4L7 5Z'),
    line('m10 8 3-1m-2 4 3-1m-2 4 3-1'),
  ]),
  taco: icon('taco', [
    path('M2 18Q1 3 12 3t10 15Z'),
    path('M3 17q1-9 9-9t9 9Z'),
    line('m5 8 3-2 3 2 3-2 4 3M7 12h.1m4 3h.1m5-3h.1'),
  ]),
  'treasure-chest': icon('treasure-chest', [
    path('M3 11V7q0-5 9-5t9 5v4Z'),
    rect(3, 11, 18, 11, 2),
    line('M7 3v19M17 3v19M3 15h18'),
    rect(10, 12, 4, 5, 1),
  ]),
  unicorn: icon('unicorn', [
    path('m13 6 3-5 1 6 4 5-1 4-5-1v7H4q-1-9 6-14L8 3Z'),
    line('M11 8q-5 6-5 12m6-11-2 5'),
    circle(17, 11, 0.5),
  ]),
  ukulele: icon('ukulele', [
    path('M7 12q-5-2-5 4t5 6q6 0 5-5l-2-2 8-8-2-2Z'),
    rect(17, 2, 4, 6, 1),
    circle(7, 17, 2),
    line('m7 17 12-12m-14 14 3 1'),
  ]),
  vampire: icon('vampire', [
    path('M4 7 2 3l7 2q3-4 6 0l7-2-2 4v8l3 8-11-4-11 4 3-8Z'),
    path('M7 6h10v7l-5 5-5-5Z'),
    line('M9 9h1m4 0h1m-6 3h6m-5 0v3m4-3v3'),
  ]),
  vulture: icon('vulture', [
    path('M3 21q-1-13 8-10V6q0-5 5-4l4 3-1 4-4-1v5q6 1 6 8Z'),
    path('m19 5 4 1-3 4Z'),
    line('M6 18q5-7 10 0m-8-6h8'),
    circle(16, 5, 0.5),
  ]),
  watermelon: icon('watermelon', [
    path('m2 5 20 0q-1 17-10 17T2 5Z'),
    path('M5 5h14q-1 13-7 13T5 5Z'),
    line('M8 8v2m4-2v2m4-2v2m-6 3v2m4-2v2'),
  ]),
  windmill: icon('windmill', [
    path('M9 12h6l2 11H7Z'),
    path('m12 11-8-3-2-5 10 6 3-7h5l-6 9 8 3v5l-10-6-4 7H3Z'),
    circle(12, 11, 2),
  ]),
  'xray-glasses': icon('xray-glasses', [
    rect(2, 8, 8, 8, 2),
    rect(14, 8, 8, 8, 2),
    line('M10 11h4M2 10V5m20 5V5M4 10l4 4m0-4-4 4m12-4 4 4m0-4-4 4'),
  ]),
  'xwing-glider': icon('xwing-glider', [
    path('m3 3 9 6 9-6-2 6-5 3 5 3 2 6-9-6-9 6 2-6 5-3-5-3Z'),
    path('m12 3 2 9-2 9-2-9Z'),
  ]),
  yak: icon('yak', [
    path('M4 6 2 2l5 3h10l5-3-2 4-2 2 2 9-3 1-2 4-3-2-3 2-2-4-3-1 2-9Z'),
    ellipse(12, 15, 5, 3),
    circle(8, 10, 0.5),
    circle(16, 10, 0.5),
    line('M10 15h.1m4 0h.1'),
  ]),
  yogurt: icon('yogurt', [
    path('M4 8h16l-3 14H7Z'),
    ellipse(12, 8, 8, 3),
    path('m14 7 4-6h3l-5 8Z'),
    ellipse(12, 15, 3, 2),
  ]),
  zebra: icon('zebra', [
    path('M4 22V10l4-4V2l4 4 4-4v5l6 6-2 5-6-2v6Z'),
    line('M4 12h5m-5 4h5m-5 4h5M9 7l4 3m-1-5 3 4m1 3 3 3'),
    circle(16, 11, 0.5),
  ]),
  zombie: icon('zombie', [
    path('M5 6q0-5 7-5t7 5v11l-7 5-7-5Z'),
    path('M5 6h5V2h5v4h4'),
    circle(9, 10, 2),
    circle(16, 11, 1),
    line('m8 17 8-2m-5 1v3m3-4v3M2 9h3m14 1h3'),
  ]),
} as const satisfies Readonly<Record<string, LucideIcon>>;
