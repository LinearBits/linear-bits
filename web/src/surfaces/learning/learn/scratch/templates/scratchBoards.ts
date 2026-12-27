import type {
  SystemDesignElement,
  SystemNodeNoteTag,
  SystemPrimitiveType,
} from '@/lib/session/systemDesignElement';
import type { ScratchPadTemplate } from './scratchTemplateModel';

type Point = readonly [number, number];

/** Pen colors are part of the drawing, which keeps its own palette in every theme. */
const INK = '#475569';
const ACCENT = '#4f46e5';
const RETURN = '#0284c7';

function shape(
  id: string,
  type: SystemPrimitiveType,
  [x, y]: Point,
  [width, height]: Point,
  label: string,
  note?: string,
  noteTag: SystemNodeNoteTag = 'info',
): SystemDesignElement {
  return { id, type, x, y, width, height, label, ...(note ? { note, noteTag } : {}) };
}

const box = (
  id: string,
  at: Point,
  size: Point,
  label: string,
  note?: string,
  tag?: SystemNodeNoteTag,
) => shape(id, 'zone-box', at, size, label, note, tag);

const line = (points: readonly Point[], color = INK): string =>
  `${color}|2.5|${points.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(' ')}`;

function arrow([x0, y0]: Point, [x1, y1]: Point, color = INK): string {
  const angle = Math.atan2(y1 - y0, x1 - x0);
  const head = Math.max(10, Math.min(18, Math.hypot(x1 - x0, y1 - y0) * 0.22));
  const wing = (turn: number): Point => [
    x1 - head * Math.cos(angle + turn),
    y1 - head * Math.sin(angle + turn),
  ];
  return line([[x0, y0], [x1, y1], wing(-Math.PI / 6), [x1, y1], wing(Math.PI / 6)], color);
}

const board = (
  definition: Omit<ScratchPadTemplate, 'payload' | 'category'> & {
    readonly shapes: readonly SystemDesignElement[];
    readonly strokes?: readonly string[];
  },
): ScratchPadTemplate => {
  const { shapes, strokes = [], ...template } = definition;
  return {
    ...template,
    category: 'whiteboard',
    payload: {
      type: 'whiteboard',
      codeLang: 'typescript',
      title: template.title,
      tags: (template.tags ?? []).slice(0, 2),
      content: JSON.stringify({ elements: [], strokes, sysElements: shapes }),
    },
  };
};

const CELL = 92;
const ARRAY = [1, 3, 4, 6, 8, 9, 11, 15];

export const BOARD_TEMPLATES: readonly ScratchPadTemplate[] = [
  board({
    id: 'web-service',
    title: 'Web service',
    description: 'Clients, one service, a cache, a database and slow work in a queue.',
    when: 'You are explaining how an ordinary app is put together.',
    tags: ['system-design', 'architecture', 'backend'],
    shapes: [
      box('ws-clients', [20, 24], [210, 595], 'Clients'),
      box('ws-service', [255, 24], [435, 595], 'Our service'),
      box('ws-data', [715, 24], [265, 595], 'Data'),
      shape('ws-browser', 'client', [50, 90], [150, 82], 'Browser'),
      shape('ws-phone', 'mobile-app', [50, 245], [150, 82], 'Phone app'),
      shape('ws-cdn', 'cdn', [50, 460], [150, 78], 'Static files'),
      shape('ws-lb', 'load-balancer', [280, 165], [150, 80], 'Load balancer'),
      shape(
        'ws-api',
        'server',
        [500, 155],
        [165, 98],
        'API',
        'Write the two or three requests that matter most.',
        'todo',
      ),
      shape('ws-queue', 'queue', [280, 445], [150, 74], 'Job queue'),
      shape('ws-worker', 'worker', [500, 440], [165, 84], 'Background jobs'),
      shape(
        'ws-cache',
        'cache',
        [745, 95],
        [205, 80],
        'Cache',
        'What is safe to show a few seconds late?',
        'info',
      ),
      shape('ws-db', 'database', [745, 265], [205, 94], 'Main database'),
      shape('ws-files', 'blob-storage', [745, 450], [205, 80], 'Uploaded files'),
    ],
    strokes: [
      arrow([200, 131], [280, 190], ACCENT),
      arrow([200, 286], [280, 222], ACCENT),
      arrow([430, 205], [500, 205], ACCENT),
      arrow([665, 185], [745, 138]),
      arrow([665, 225], [745, 300]),
      arrow([560, 253], [380, 445]),
      arrow([430, 482], [500, 482]),
      arrow([665, 482], [745, 490]),
      arrow([640, 440], [765, 359]),
    ],
  }),
  board({
    id: 'event-pipeline',
    title: 'Event pipeline',
    description: 'Events from many places, one stream, and two readers that go at their own pace.',
    when: 'Data keeps arriving and more than one team needs it.',
    tags: ['data', 'streaming', 'system-design'],
    shapes: [
      box('ep-in', [20, 24], [215, 595], 'Where events start'),
      box('ep-mid', [255, 24], [440, 595], 'Move and change them'),
      box('ep-out', [715, 24], [265, 595], 'Who reads them'),
      shape('ep-app', 'server', [50, 100], [155, 80], 'App events'),
      shape('ep-db', 'cdc-stream', [50, 265], [155, 80], 'Database changes'),
      shape('ep-device', 'iot-gateway', [50, 430], [155, 80], 'Devices'),
      shape(
        'ep-stream',
        'event-stream',
        [285, 260],
        [165, 90],
        'Event stream',
        'Which key keeps related events in order?',
        'todo',
      ),
      shape(
        'ep-process',
        'stream-processor',
        [510, 150],
        [160, 86],
        'Clean and join',
        'The same event can arrive twice. What makes the second one harmless?',
        'bottleneck',
      ),
      shape('ep-dead', 'queue', [510, 430], [160, 76], 'Failed events'),
      shape('ep-live', 'timeseries-db', [745, 100], [205, 80], 'Live dashboard'),
      shape('ep-store', 'data-warehouse', [745, 265], [205, 86], 'Reports'),
      shape('ep-alert', 'notification', [745, 435], [205, 76], 'Alert a person'),
    ],
    strokes: [
      arrow([205, 140], [285, 280], ACCENT),
      arrow([205, 305], [285, 305], ACCENT),
      arrow([205, 470], [285, 335], ACCENT),
      arrow([450, 290], [510, 200], ACCENT),
      arrow([670, 180], [745, 145]),
      arrow([670, 210], [745, 300]),
      arrow([590, 236], [590, 430]),
      arrow([670, 470], [745, 472]),
    ],
  }),
  board({
    id: 'request-steps',
    title: 'One request, step by step',
    description: 'Four lanes and seven numbered steps, there and back.',
    when: 'People disagree about what calls what.',
    tags: ['sequence', 'api', 'flow'],
    shapes: [
      box('rs-a', [20, 24], [225, 595], 'Screen'),
      box('rs-b', [265, 24], [225, 595], 'API'),
      box('rs-c', [510, 24], [225, 595], 'Service'),
      box('rs-d', [755, 24], [225, 595], 'Database'),
      box('rs-1', [38, 80], [189, 52], '1. Sends the form'),
      box('rs-2', [283, 145], [189, 52], '2. Checks who it is'),
      box('rs-3', [528, 215], [189, 52], '3. Applies the rules'),
      box('rs-4', [773, 290], [189, 52], '4. Saves in one step'),
      box('rs-5', [528, 375], [189, 52], '5. Builds the answer'),
      box('rs-6', [283, 455], [189, 52], '6. Picks a status'),
      box(
        'rs-7',
        [38, 535],
        [189, 52],
        '7. Shows the result',
        'What does the person see if step 4 fails?',
        'todo',
      ),
    ],
    strokes: [
      arrow([227, 112], [283, 160], ACCENT),
      arrow([472, 178], [528, 230], ACCENT),
      arrow([717, 250], [773, 306], ACCENT),
      arrow([773, 328], [717, 392], RETURN),
      arrow([528, 410], [472, 472], RETURN),
      arrow([283, 490], [227, 552], RETURN),
    ],
  }),
  board({
    id: 'state-map',
    title: 'States of one thing',
    description: 'An order from draft to delivered, with the two ways it can end early.',
    when: 'A record has a status and nobody knows every way it can change.',
    tags: ['state-machine', 'workflow', 'orders'],
    shapes: [
      box('st-draft', [40, 210], [150, 80], 'Draft'),
      box('st-placed', [250, 210], [150, 80], 'Placed'),
      box(
        'st-paid',
        [460, 210],
        [150, 80],
        'Paid',
        'Can it be paid twice? What stops that?',
        'security',
      ),
      box('st-sent', [670, 210], [150, 80], 'Shipped'),
      box('st-done', [830, 60], [150, 80], 'Delivered'),
      box('st-cancel', [250, 430], [150, 80], 'Canceled', 'Until when is this allowed?', 'todo'),
      box('st-refund', [565, 430], [150, 80], 'Refunded'),
      box('st-rule', [40, 40], [330, 90], 'For each arrow, write what causes it'),
    ],
    strokes: [
      arrow([190, 250], [250, 250], ACCENT),
      arrow([400, 250], [460, 250], ACCENT),
      arrow([610, 250], [670, 250], ACCENT),
      arrow([790, 210], [880, 140], ACCENT),
      arrow([115, 290], [250, 440]),
      arrow([325, 290], [325, 430]),
      arrow([535, 290], [615, 430]),
      arrow([745, 290], [670, 430]),
    ],
  }),
  board({
    id: 'recursion-tree',
    title: 'Recursion tree',
    description: 'How fib(5) splits into smaller calls, with the repeated ones marked.',
    when: 'You want to see why saving answers helps.',
    tags: ['recursion', 'dynamic-programming', 'tree'],
    shapes: [
      box('rt-5', [440, 40], [120, 58], 'fib(5)'),
      box('rt-4', [230, 160], [120, 58], 'fib(4)'),
      box(
        'rt-3b',
        [650, 160],
        [120, 58],
        'fib(3)',
        'Already worked out on the left. Save it.',
        'bottleneck',
      ),
      box('rt-3a', [120, 280], [120, 58], 'fib(3)'),
      box('rt-2b', [340, 280], [120, 58], 'fib(2)', 'Repeated.', 'bottleneck'),
      box('rt-2c', [560, 280], [120, 58], 'fib(2)', 'Repeated.', 'bottleneck'),
      box('rt-1c', [780, 280], [120, 58], 'fib(1) = 1'),
      box('rt-2a', [50, 400], [120, 58], 'fib(2)'),
      box('rt-1a', [200, 400], [120, 58], 'fib(1) = 1'),
      box('rt-count', [40, 510], [430, 100], 'Calls without saving: 15'),
      box('rt-saved', [530, 510], [430, 100], 'Different calls: 6, so save six answers'),
    ],
    strokes: [
      arrow([470, 98], [310, 160], ACCENT),
      arrow([530, 98], [690, 160], ACCENT),
      arrow([265, 218], [195, 280], ACCENT),
      arrow([315, 218], [380, 280], ACCENT),
      arrow([685, 218], [605, 280], ACCENT),
      arrow([735, 218], [815, 280], ACCENT),
      arrow([160, 338], [120, 400], ACCENT),
      arrow([200, 338], [250, 400], ACCENT),
    ],
  }),
  board({
    id: 'two-pointers',
    title: 'Two pointers on a sorted list',
    description: 'Eight cells, both pointers in place, and room for the rule that moves them.',
    when: 'You are tracing a list by hand.',
    tags: ['array', 'two-pointers', 'trace'],
    shapes: [
      ...ARRAY.map((value, index) =>
        box(`tp-${index}`, [100 + index * 100, 170], [CELL, 74], String(value)),
      ),
      box('tp-goal', [100, 50], [360, 70], 'Goal: two numbers that add up to 14'),
      box('tp-left', [90, 320], [112, 60], 'left'),
      box('tp-right', [790, 320], [112, 60], 'right'),
      box(
        'tp-move',
        [100, 430],
        [380, 180],
        'When does each pointer move?',
        'Too small: move left. Too large: move right.',
        'info',
      ),
      box('tp-true', [510, 430], [390, 180], 'What stays true after every move?'),
    ],
    strokes: [arrow([146, 320], [146, 250], ACCENT), arrow([846, 320], [846, 250], ACCENT)],
  }),
  board({
    id: 'graph-search',
    title: 'Graph search',
    description: 'Seven nodes with a queue and a visited list to fill in as you go.',
    when: 'You are tracing a search by hand.',
    tags: ['graph', 'bfs', 'trace'],
    shapes: [
      box('gs-a', [60, 250], [90, 66], 'A', 'Start here.', 'info'),
      box('gs-b', [240, 110], [90, 66], 'B'),
      box('gs-c', [240, 390], [90, 66], 'C'),
      box('gs-d', [430, 50], [90, 66], 'D'),
      box('gs-e', [430, 250], [90, 66], 'E'),
      box('gs-f', [430, 450], [90, 66], 'F'),
      box('gs-g', [590, 250], [90, 66], 'G'),
      box('gs-queue', [715, 24], [265, 285], 'Queue: A'),
      box('gs-seen', [715, 334], [265, 285], 'Visited, in order'),
    ],
    strokes: [
      arrow([150, 265], [240, 160]),
      arrow([150, 300], [240, 405]),
      arrow([330, 130], [430, 92]),
      arrow([330, 165], [430, 262]),
      arrow([330, 405], [430, 305]),
      arrow([330, 435], [430, 476]),
      arrow([520, 283], [590, 283]),
      arrow([520, 460], [620, 316]),
    ],
  }),
  board({
    id: 'data-model',
    title: 'Tables and how they join',
    description: 'A small shop in four tables, with the keys that connect them.',
    when: 'You need to agree on what is stored before anyone writes code.',
    tags: ['database', 'data-model', 'schema'],
    shapes: [
      box('dm-customer', [40, 60], [250, 220], 'Customer'),
      box('dm-customer-id', [60, 105], [210, 42], 'id'),
      box('dm-customer-name', [60, 157], [210, 42], 'name'),
      box(
        'dm-customer-email',
        [60, 209],
        [210, 42],
        'email',
        'Can two customers share one?',
        'todo',
      ),
      box('dm-order', [390, 60], [250, 220], 'Order'),
      box('dm-order-id', [410, 105], [210, 42], 'id'),
      box('dm-order-customer', [410, 157], [210, 42], 'customer_id'),
      box('dm-order-placed', [410, 209], [210, 42], 'placed_at'),
      box('dm-line', [390, 370], [250, 240], 'Order line'),
      box('dm-line-order', [410, 415], [210, 42], 'order_id'),
      box('dm-line-product', [410, 467], [210, 42], 'product_id'),
      box(
        'dm-line-price',
        [410, 519],
        [210, 42],
        'price_paid',
        'Copied from the product, so an old order keeps its old price.',
        'info',
      ),
      box('dm-product', [720, 370], [250, 220], 'Product'),
      box('dm-product-id', [740, 415], [210, 42], 'id'),
      box('dm-product-name', [740, 467], [210, 42], 'name'),
      box('dm-product-price', [740, 519], [210, 42], 'price'),
    ],
    strokes: [
      arrow([270, 126], [410, 178], ACCENT),
      arrow([430, 280], [430, 370], ACCENT),
      arrow([740, 436], [620, 488], ACCENT),
    ],
  }),
  board({
    id: 'effort-and-value',
    title: 'Effort and value',
    description: 'Four squares that turn a long list into an order to work in.',
    when: 'Everything on the list looks important.',
    tags: ['planning', 'priorities', 'matrix'],
    shapes: [
      box('ev-now', [60, 40], [430, 275], 'Do now: high value, little work'),
      box(
        'ev-plan',
        [520, 40],
        [430, 275],
        'Plan it: high value, a lot of work',
        'What is the first small piece?',
        'todo',
      ),
      box('ev-fill', [60, 340], [430, 275], 'When there is time: low value, little work'),
      box('ev-drop', [520, 340], [430, 275], 'Say no: low value, a lot of work'),
    ],
    strokes: [arrow([60, 625], [955, 625]), arrow([35, 600], [35, 45])],
  }),
  board({
    id: 'memory-route',
    title: 'Memory route',
    description: 'Six places in a home, in the order you walk them, one idea in each.',
    when: 'You have a list to remember in order.',
    tags: ['memory', 'recall', 'route'],
    shapes: [
      box(
        'mr-1',
        [40, 50],
        [270, 230],
        '1. Front door',
        'What happens here that you cannot miss?',
        'todo',
      ),
      box('mr-2', [365, 50], [270, 230], '2. Coat hooks'),
      box('mr-3', [690, 50], [270, 230], '3. Kitchen table'),
      box('mr-4', [690, 370], [270, 230], '4. Sink'),
      box('mr-5', [365, 370], [270, 230], '5. Sofa'),
      box(
        'mr-6',
        [40, 370],
        [270, 230],
        '6. Back window',
        'Walk the route backward once without looking.',
        'info',
      ),
    ],
    strokes: [
      arrow([310, 165], [365, 165], ACCENT),
      arrow([635, 165], [690, 165], ACCENT),
      arrow([825, 280], [825, 370], ACCENT),
      arrow([690, 485], [635, 485], ACCENT),
      arrow([365, 485], [310, 485], ACCENT),
    ],
  }),
];
