import { chain, lanes, type BoardPreset, type CardSpec } from './ideaBoardPresetTypes';

const apiDesign: BoardPreset = {
  id: 'api-design',
  title: 'API design',
  description:
    'Who calls it, the resources, one full request and reply, errors, limits and changes.',
  category: 'Engineering',
  keywords: ['rest', 'endpoint', 'contract', 'http', 'backend', 'interview'],
  ...lanes([
    {
      key: 'callers',
      title: 'Callers and needs',
      color: 'sky',
      cards: [
        {
          key: 'who',
          kind: 'question',
          title: 'Who calls this?',
          body: 'Our own app, partners, or anyone with a key?',
        },
        {
          key: 'jobs',
          title: 'What they need to do',
          body: 'Create an order. See its status. Cancel it before it ships.',
        },
        {
          key: 'load',
          title: 'How much',
          body: 'Calls a second at the busiest time, and the largest reply.',
        },
      ],
    },
    {
      key: 'resources',
      title: 'Resources',
      description: 'Names, not verbs. Plural and stable.',
      color: 'lavender',
      cards: [
        {
          key: 'list',
          title: 'GET /orders',
          body: 'Newest first. Pages with a cursor, 50 at a time.',
          color: 'lavender',
        },
        {
          key: 'create',
          title: 'POST /orders',
          body: 'Safe to retry with the same Idempotency-Key.',
          color: 'lavender',
        },
        {
          key: 'cancel',
          title: 'POST /orders/{id}/cancel',
          body: 'Allowed until the order ships.',
          color: 'lavender',
        },
      ],
    },
    {
      key: 'contract',
      title: 'One call, in full',
      color: 'mint',
      cards: [
        {
          key: 'request',
          kind: 'code',
          title: 'Request',
          language: 'json',
          body: '{\n  "customer_id": "cus_1042",\n  "items": [{ "sku": "MUG-01", "quantity": 2 }],\n  "note": "Leave at the front desk"\n}\n',
        },
        {
          key: 'reply',
          kind: 'code',
          title: 'Reply, 201 Created',
          language: 'json',
          body: '{\n  "id": "ord_9f2c",\n  "status": "pending",\n  "total": { "amount": 2400, "currency": "USD" },\n  "created_at": "2027-01-14T09:30:00Z"\n}\n',
        },
      ],
    },
    {
      key: 'edges',
      title: 'When it goes wrong',
      color: 'rose',
      cards: [
        {
          key: 'error',
          kind: 'code',
          title: 'One error shape',
          language: 'json',
          body: '{\n  "error": {\n    "code": "out_of_stock",\n    "message": "MUG-01 has 1 left. Order fewer or remove it.",\n    "field": "items[0].quantity"\n  }\n}\n',
        },
        {
          key: 'limits',
          title: 'Limits',
          body: 'Calls a minute for each key. Reply 429 and say when to try again.',
          color: 'rose',
        },
      ],
    },
    {
      key: 'later',
      title: 'Safety and change',
      color: 'amber',
      cards: [
        {
          key: 'auth',
          kind: 'question',
          title: 'Who may do what?',
          body: 'Can a key read orders that belong to someone else?',
        },
        {
          key: 'version',
          kind: 'decision',
          title: 'How it will change',
          body: 'New fields are safe. What is not?',
          meta: { options: 'Version in the path\nVersion in a header\nOnly add, never break' },
        },
      ],
    },
  ]),
  links: [
    { from: 'jobs', to: 'create', relation: 'leads' },
    { from: 'create', to: 'request', relation: 'leads' },
    { from: 'request', to: 'reply', relation: 'leads', label: 'works' },
    { from: 'request', to: 'error', relation: 'branch', label: 'fails' },
  ],
};

const table = (key: string, title: string, fields: string, color: CardSpec['color']): CardSpec => ({
  key,
  title,
  body: fields,
  color,
  shape: 'card',
  width: 260,
  height: 212,
});

const dataModel: BoardPreset = {
  id: 'data-model',
  title: 'Data model',
  description: 'Tables, keys and how they join, plus the questions the data has to answer.',
  category: 'Engineering',
  keywords: ['schema', 'database', 'entity relationship', 'erd', 'sql', 'tables'],
  ...lanes(
    [
      {
        key: 'tables',
        title: 'Tables',
        label: 'Key first, then fields',
        description: 'A line between two tables is a foreign key. The label says how many.',
        color: 'sky',
        cols: 4,
        cards: [
          table('customers', 'customers', 'id (key)\nemail, unique\nname\ncreated_at', 'sky'),
          table(
            'orders',
            'orders',
            'id (key)\ncustomer_id → customers\nstatus\nplaced_at',
            'lavender',
          ),
          table(
            'order_items',
            'order_items',
            'order_id → orders\nproduct_id → products\nquantity\nunit_price at the time',
            'mint',
          ),
          table('products', 'products', 'id (key)\nsku, unique\nname\nprice', 'amber'),
        ],
      },
      {
        key: 'questions',
        title: 'What it has to answer',
        description: 'Start here. The model is right when these are easy.',
        color: 'mint',
        cols: 4,
        cards: [
          {
            key: 'q-1',
            kind: 'question',
            title: 'Orders for one customer?',
            body: 'Index: customer_id, placed_at.',
          },
          {
            key: 'q-2',
            kind: 'question',
            title: 'Best sellers this month?',
            body: 'Can it wait, or must it be live?',
          },
          {
            key: 'q-3',
            kind: 'question',
            title: 'What did it cost then?',
            body: 'Why the price is copied onto the line.',
          },
          { key: 'q-4', kind: 'question', title: 'Another question' },
        ],
      },
      {
        key: 'rules',
        title: 'Rules and trade-offs',
        color: 'rose',
        cols: 3,
        cards: [
          {
            key: 'ddl',
            kind: 'code',
            title: 'One table, for real',
            language: 'sql',
            body: 'CREATE TABLE order_items (\n  order_id   bigint NOT NULL REFERENCES orders (id),\n  product_id bigint NOT NULL REFERENCES products (id),\n  quantity   int NOT NULL CHECK (quantity > 0),\n  unit_price int NOT NULL,\n  PRIMARY KEY (order_id, product_id)\n);\n',
          },
          {
            key: 'never',
            title: 'Must never happen',
            body: 'An order line with no order. Two customers with one email.',
            color: 'rose',
          },
          {
            key: 'delete',
            kind: 'decision',
            title: 'When something is deleted',
            meta: {
              options: 'Keep it, mark it deleted\nRemove it and its lines\nRefuse while it is used',
            },
          },
        ],
      },
    ],
    { direction: 'column' },
  ),
  links: [
    { from: 'customers', to: 'orders', relation: 'depends', label: 'one to many' },
    { from: 'orders', to: 'order_items', relation: 'depends', label: 'one to many' },
    { from: 'products', to: 'order_items', relation: 'depends', label: 'one to many' },
    { from: 'q-3', to: 'order_items', relation: 'supports' },
  ],
};

const threatModel: BoardPreset = {
  id: 'threat-model',
  title: 'Threat model',
  description:
    'What you protect, how data moves, six ways it can go wrong and what you do about it.',
  category: 'Engineering',
  keywords: ['security', 'stride', 'risk', 'attack', 'privacy', 'review'],
  ...lanes(
    [
      {
        key: 'flow',
        title: 'How data moves',
        label: 'Mark each trust line',
        description: 'Follow one piece of data from the person to where it rests.',
        color: 'sky',
        cols: 4,
        cards: [
          {
            key: 'person',
            title: 'Person',
            body: 'Signed in, or a stranger?',
            shape: 'pill',
            color: 'sky',
          },
          {
            key: 'edge',
            title: 'Public door',
            body: 'Everything after this line is ours to protect.',
            shape: 'hexagon',
            color: 'amber',
          },
          {
            key: 'service',
            title: 'Our service',
            body: 'Checks who is asking, every time.',
            color: 'lavender',
          },
          {
            key: 'store',
            title: 'Where it rests',
            body: 'What is in here that someone would want?',
            shape: 'cylinder',
            color: 'mint',
          },
        ],
      },
      {
        key: 'threats',
        title: 'What could go wrong',
        label: 'Six questions',
        description: 'Ask each one about every step above. Skip the ones that truly cannot happen.',
        color: 'rose',
        cols: 3,
        cards: [
          {
            key: 'spoofing',
            kind: 'question',
            title: 'Can someone pretend?',
            body: 'Use another person’s name, session or key.',
          },
          {
            key: 'tampering',
            kind: 'question',
            title: 'Can they change it?',
            body: 'Edit data on the way or at rest.',
          },
          {
            key: 'repudiation',
            kind: 'question',
            title: 'Could they deny it?',
            body: 'Do we keep a record we can trust?',
          },
          {
            key: 'disclosure',
            kind: 'question',
            title: 'Can it leak?',
            body: 'In a reply, a log, a link or a backup.',
          },
          {
            key: 'denial',
            kind: 'question',
            title: 'Can they stop it?',
            body: 'One caller using everything up.',
          },
          {
            key: 'elevation',
            kind: 'question',
            title: 'Can they gain rights?',
            body: 'Do more than their role allows.',
          },
        ],
      },
      {
        key: 'answers',
        title: 'What we do about it',
        label: 'Owned',
        color: 'mint',
        cols: 4,
        cards: [
          {
            key: 'fix-1',
            title: 'Fix before launch',
            body: 'Owner and how we test it.',
            color: 'rose',
            priority: true,
            tags: ['action'],
          },
          {
            key: 'fix-2',
            title: 'Fix after launch',
            body: 'Owner and date.',
            color: 'amber',
            tags: ['action'],
          },
          { key: 'accept', title: 'We accept', body: 'Why it is fine, and who agreed.' },
          {
            key: 'watch',
            title: 'We watch for',
            body: 'The signal, and who gets the alert.',
            color: 'mint',
          },
        ],
      },
    ],
    { direction: 'column' },
  ),
  links: [
    ...chain('person', 'edge', 'service', 'store'),
    { from: 'disclosure', to: 'fix-1', relation: 'leads' },
    { from: 'denial', to: 'watch', relation: 'leads' },
  ],
};

export const ENGINEERING_PRESETS: readonly BoardPreset[] = [apiDesign, dataModel, threatModel];
