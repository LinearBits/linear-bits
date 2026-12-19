import { describe, expect, it } from 'vitest';
import { nQueensPlugin } from '../n-queens';
import { deriveAlgorithmScene, type AlgorithmCanvasMeta } from './model';

const meta: AlgorithmCanvasMeta = {
  id: 'test-array',
  title: 'Two pointers',
  category: 'arrays',
  tags: ['array'],
  pattern: 'Move both pointers toward the answer',
};

describe('deriveAlgorithmScene', () => {
  it('shows database source tables and the query result across the timeline', () => {
    const databaseMeta: AlgorithmCanvasMeta = {
      id: 'prep-database-customer-order-counts',
      title: 'Customer Order Counts',
      category: 'database',
      pattern: 'LEFT JOIN plus COUNT of right-side ID',
    };
    const input = {
      customers: [
        { id: 1, name: 'Ava' },
        { id: 2, name: 'Ben' },
      ],
      orders: [{ id: 10, customerId: 1 }],
    };
    const source = deriveAlgorithmScene(
      databaseMeta,
      { input, phase: 'source', results: [] },
      'SOURCE',
    );
    const result = deriveAlgorithmScene(
      databaseMeta,
      {
        input,
        phase: 'result',
        results: [
          { Customer: 'Ava', OrderCount: 1 },
          { Customer: 'Ben', OrderCount: 0 },
        ],
      },
      'RESULT',
    );

    expect(source.layout).toBe('sequence');
    expect(result.layout).toBe('sequence');
    expect(source.nodes.map((item) => item.id)).toEqual([
      'database-table-customers',
      'database-table-orders',
      'database-operation',
      'database-result',
    ]);
    expect(source.nodes.find((item) => item.id === 'database-result')?.data.value).toBe('pending');
    expect(result.nodes.find((item) => item.id === 'database-result')?.data.value).toBe('2 rows');
    expect(result.nodes.find((item) => item.id === 'database-result')?.data.details).toContain(
      'Customer:Ben · OrderCount:0',
    );
    expect(
      result.edges.every(
        (item) =>
          result.nodes.some((node) => node.id === item.source) &&
          result.nodes.some((node) => node.id === item.target),
      ),
    ).toBe(true);
  });

  it('turns sequence state into connected, pointer-aware nodes', () => {
    const scene = deriveAlgorithmScene(
      meta,
      { nums: [2, 4, 6, 8], left: 1, right: 3, done: false },
      'COMPARE',
    );

    expect(scene.layout).toBe('sequence');
    expect(scene.nodes.filter((node) => node.data.index !== undefined)).toHaveLength(4);
    expect(scene.nodes.find((node) => node.data.index === 1)?.data.pointers).toContain('left');
    expect(scene.edges.some((edge) => edge.animated)).toBe(true);
    expect(scene.edges.find((edge) => edge.id === 'state-edge')?.source).toBe('item-1');
  });

  it('wires the live-state edge from the current index, not the last cell', () => {
    const scene = deriveAlgorithmScene(
      meta,
      {
        nums: [2, 3, -2, 4],
        i: 0,
        v: 2,
        swapped: false,
        curMax: 2,
        curMin: 2,
        best: 2,
      },
      'INIT',
    );

    const item0 = scene.nodes.find((node) => node.id === 'item-0');
    const item1 = scene.nodes.find((node) => node.id === 'item-1');
    const stateEdge = scene.edges.find((edge) => edge.id === 'state-edge');

    expect(stateEdge?.source).toBe('item-0');
    expect(stateEdge?.target).toBe('live-state');
    expect(item1?.position.x ?? 0).toBeGreaterThanOrEqual(
      (item0?.position.x ?? 0) + (item0?.width ?? 112),
    );
  });

  it('keeps accent color on the current cell and state edge only', () => {
    const scene = deriveAlgorithmScene(
      meta,
      {
        nums: [2, 3, -2, 4],
        i: 1,
        v: 3,
        hi: 2,
        lo: 6,
        swapped: false,
        curMax: 6,
        curMin: 3,
        best: 6,
      },
      'EXTEND',
    );

    expect(scene.nodes.find((node) => node.id === 'item-0')?.data.tone).toBe('muted');
    expect(scene.nodes.find((node) => node.id === 'item-1')?.data.tone).toBe('active');
    expect(scene.nodes.find((node) => node.id === 'item-2')?.data.tone).toBe('warn');
    expect(scene.nodes.find((node) => node.id === 'live-state')?.data.tone).toBe('idle');
    expect(scene.nodes.find((node) => node.id === 'item-2')?.data.pointers).toEqual([]);
    expect(
      scene.edges
        .filter((edge) => String(edge.className).includes('is-active'))
        .map((edge) => edge.id),
    ).toEqual(['state-edge']);
  });

  it('lays tree arrays out as a parent-child graph', () => {
    const scene = deriveAlgorithmScene(
      { ...meta, id: 'test-tree', category: 'trees' },
      { tree: [8, 4, 12, 2, 6, null, 14], current: 4 },
      'VISIT',
    );

    expect(scene.layout).toBe('tree');
    expect(scene.nodes.some((node) => node.id === 'item-4')).toBe(true);
    expect(scene.edges.some((edge) => edge.target === 'item-4')).toBe(true);
  });

  it('creates a compact grid for matrix state', () => {
    const scene = deriveAlgorithmScene(
      { ...meta, id: 'test-grid', category: 'matrices' },
      {
        grid: [
          [1, 2],
          [3, 4],
        ],
        row: 1,
        col: 0,
      },
      'SCAN',
    );

    expect(scene.layout).toBe('grid');
    expect(scene.nodes).toHaveLength(4);
    expect(scene.nodes.find((node) => node.id === 'grid-1-0')?.data.tone).toBe('active');
  });

  it('converts N-Queens frames into a chessboard with attack geometry', () => {
    const input = nQueensPlugin.inputs[0]!;
    const frames = nQueensPlugin.record(input.value);
    const conflictFrame = frames.find((frame) => frame.move.type === 'CONFLICT')!;
    const scene = deriveAlgorithmScene(
      {
        id: nQueensPlugin.meta.id,
        title: nQueensPlugin.meta.title,
        tags: nQueensPlugin.meta.tags,
      },
      conflictFrame.state,
      conflictFrame.move.type,
    );

    expect(scene.layout).toBe('grid');
    expect(scene.nodes.filter((node) => /^queen-\d+-\d+$/.test(node.id))).toHaveLength(16);
    expect(scene.nodes.some((node) => node.data.label === '♛')).toBe(true);
    expect(scene.nodes.some((node) => node.data.tone === 'warn')).toBe(true);
    expect(scene.edges.some((edge) => edge.id.startsWith('queen-attack-'))).toBe(true);
  });

  it('keeps coordinate overlays and path edges on board frames', () => {
    const scene = deriveAlgorithmScene(
      { ...meta, id: 'test-word-search', category: 'matrices', tags: ['backtracking'] },
      {
        board: [
          ['A', 'B', 'C'],
          ['D', 'E', 'F'],
        ],
        cur: [0, 2],
        path: [
          [0, 0],
          [0, 1],
          [0, 2],
        ],
      },
      'MARK',
    );

    expect(scene.layout).toBe('grid');
    expect(scene.nodes.find((node) => node.id === 'grid-0-2')?.data.tone).toBe('active');
    expect(scene.edges).toHaveLength(2);
    expect(scene.edges[scene.edges.length - 1]?.animated).toBe(true);
  });

  it('does not mistake tuple results for a matrix board', () => {
    const scene = deriveAlgorithmScene(
      { ...meta, id: 'test-backtracking', category: 'backtracking', tags: ['backtracking'] },
      {
        path: ['a', 'b'],
        results: [
          [1, 2],
          [3, 4],
        ],
      },
      'CHOOSE',
    );

    expect(scene.layout).not.toBe('grid');
  });

  it('turns strings into character nodes with live pointers', () => {
    const scene = deriveAlgorithmScene(
      { ...meta, id: 'test-string', category: 'strings' },
      { s: 'abba', left: 1, right: 2 },
      'COMPARE',
    );

    expect(scene.layout).toBe('sequence');
    expect(scene.nodes.filter((node) => node.data.index !== undefined)).toHaveLength(4);
    expect(scene.nodes.find((node) => node.data.index === 1)?.data.pointers).toContain('left');
  });

  it('packs intervals and operation streams into connected nodes', () => {
    const intervals = deriveAlgorithmScene(
      { ...meta, id: 'test-intervals', category: 'intervals' },
      {
        intervals: [
          [1, 3],
          [2, 5],
          [8, 10],
        ],
        current: 1,
      },
      'MERGE',
    );
    const operations = deriveAlgorithmScene(
      { ...meta, id: 'test-ops', category: 'streams-io' },
      {
        ops: [
          { kind: 'push', value: 4 },
          { kind: 'pop', value: 4 },
        ],
        i: 0,
      },
      'APPLY',
    );

    expect(intervals.layout).toBe('timeline');
    expect(intervals.nodes.find((node) => node.data.index === 1)?.data.tone).toBe('active');
    expect(operations.nodes.filter((node) => node.data.index !== undefined)).toHaveLength(2);
  });

  it('expands hash-map entries into a relationship graph', () => {
    const scene = deriveAlgorithmScene(
      { ...meta, id: 'test-map', category: 'hash-maps' },
      { counts: { alpha: 2, beta: 1 }, key: 'alpha' },
      'LOOKUP',
    );

    expect(scene.layout).toBe('tree');
    expect(scene.nodes.some((node) => node.data.label === 'alpha')).toBe(true);
    expect(scene.edges).toHaveLength(3);
  });

  it('replaces imported concept cards with an animated flow', () => {
    const scene = deriveAlgorithmScene(
      meta,
      {
        p: {
          number: '42',
          categoryTitle: 'Graph',
          pattern: 'Breadth-first search',
          visual: 'Expand one level at a time',
          time: 'O(V+E)',
          space: 'O(V)',
        },
        step: 1,
      },
      'WALKTHROUGH',
    );

    expect(scene.layout).toBe('concept');
    expect(scene.nodes).toHaveLength(4);
    expect(scene.nodes[2]?.data.tone).toBe('active');
    expect(scene.edges).toHaveLength(3);
  });
});
