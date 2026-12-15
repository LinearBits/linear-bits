import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GraphBoard } from './GraphBoard';
import {
  circleLayout,
  layeredLayout,
  gridLayout,
  forceDirectedLayout,
  hierarchicalDagLayout,
} from '../shared/graphLayout';

describe('GraphBoard', () => {
  it('renders nodes, labels, and straight edges correctly', () => {
    const adj = [[1], [0]];
    const pos: [number, number][] = [
      [50, 50],
      [150, 50],
    ];
    const html = renderToStaticMarkup(
      <GraphBoard
        adj={adj}
        pos={pos}
        nodeClass={(n) => `team-${n}`}
        label={(n) => `Node ${n}`}
      />,
    );

    expect(html).toContain('Node 0');
    expect(html).toContain('Node 1');
    expect(html).toContain('graph-board-canvas');
    expect(html).toContain('d="M 50 50 L 150 50"');
  });

  it('renders curved quadratic arcs for bidirectional directed pairs', () => {
    const adj = [
      [1], // 0 -> 1
      [0], // 1 -> 0
    ];
    const pos: [number, number][] = [
      [50, 100],
      [200, 100],
    ];
    const html = renderToStaticMarkup(
      <GraphBoard
        adj={adj}
        pos={pos}
        nodeClass={() => 'node'}
        directed
        curved
      />,
    );

    // Both edges should be drawn with curved Bezier paths (Q cx cy)
    const curveMatches = html.match(/d="M [^"]* Q [^"]*"/g);
    expect(curveMatches).toHaveLength(2);
  });

  it('renders animated energy pulse when an edge is hot', () => {
    const adj = [[1], []];
    const pos: [number, number][] = [
      [40, 40],
      [120, 120],
    ];
    const html = renderToStaticMarkup(
      <GraphBoard
        adj={adj}
        pos={pos}
        nodeClass={() => 'node'}
        highlightEdge={[0, 1]}
      />,
    );

    expect(html).toContain('graph-edge-pulse');
  });

  it('renders pulsing halo on active and inspected nodes', () => {
    const adj = [[1], []];
    const pos: [number, number][] = [
      [60, 60],
      [140, 140],
    ];
    const html = renderToStaticMarkup(
      <GraphBoard
        adj={adj}
        pos={pos}
        nodeClass={() => 'node'}
        activeNode={0}
        inspectNode={1}
      />,
    );

    const halos = html.match(/class="graph-node-halo"/g);
    expect(halos).toHaveLength(2);
  });

  it('renders in-graph contextual node badges with tone colors', () => {
    const adj = [[1], []];
    const pos: [number, number][] = [
      [50, 50],
      [150, 150],
    ];
    const html = renderToStaticMarkup(
      <GraphBoard
        adj={adj}
        pos={pos}
        nodeClass={() => 'node'}
        nodeBadge={(n) => (n === 0 ? { text: 'd:0', tone: 'accent' } : { text: 'd:4', tone: 'good' })}
      />,
    );

    expect(html).toContain('graph-node-badge');
    expect(html).toContain('d:0');
    expect(html).toContain('d:4');
  });

  it('renders self-loops cleanly as cubic curves', () => {
    const adj = [[0]];
    const pos: [number, number][] = [[100, 100]];
    const html = renderToStaticMarkup(
      <GraphBoard
        adj={adj}
        pos={pos}
        nodeClass={() => 'node'}
        directed
      />,
    );

    expect(html).toContain(' C ');
  });
});

describe('graphLayout helpers', () => {
  it('computes grid layout positions accurately', () => {
    const pos = gridLayout(2, 2, 200, 200, 20);
    expect(pos).toHaveLength(4);
    expect(pos[0]).toEqual([20, 20]);
    expect(pos[1]).toEqual([180, 20]);
    expect(pos[2]).toEqual([20, 180]);
    expect(pos[3]).toEqual([180, 180]);
  });

  it('computes hierarchical DAG layout without cycles', () => {
    const adj = [
      [1, 2], // 0 -> 1, 2
      [3],    // 1 -> 3
      [3],    // 2 -> 3
      [],     // 3
    ];
    const pos = hierarchicalDagLayout(adj, 300, 200, 30);
    expect(pos).toHaveLength(4);
    // Root 0 should have smaller X than layer 1 (1 and 2), which has smaller X than sink 3
    expect(pos[0]![0]).toBeLessThan(pos[1]![0]);
    expect(pos[1]![0]).toEqual(pos[2]![0]);
    expect(pos[1]![0]).toBeLessThan(pos[3]![0]);
  });

  it('runs force-directed layout without crashing or NaN', () => {
    const adj = [
      [1, 2],
      [0, 2],
      [0, 1, 3],
      [2],
    ];
    const pos = forceDirectedLayout(adj, { iterations: 20 });
    expect(pos).toHaveLength(4);
    pos.forEach(([x, y]) => {
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
    });
  });

  it('pulls every edge once in force-directed layout, whichever way it is listed', () => {
    // The path 0-1-2-3 with a chord 0-2.
    const undirected = [[1, 2], [0, 2], [0, 1, 3], [2]];
    const expected = forceDirectedLayout(undirected);
    // Only high→low: before, these edges pulled nothing.
    expect(forceDirectedLayout([[], [0], [0, 1], [2]])).toEqual(expected);
    // Mixed, repeated, plus a self-loop and an index out of range.
    expect(forceDirectedLayout([[1, 1, 0], [2], [0, 3, 9], [2]])).toEqual(expected);
  });

  it('breaks a cycle reachable from a root at its back edge', () => {
    // 0 → 1 → 2 → 3, and 2 → 1 closes a cycle.
    const pos = hierarchicalDagLayout([[1], [2], [1, 3], []], 300, 200, 30);
    const xs = pos.map(([x]) => x);
    expect(xs[0]).toBeLessThan(xs[1]!);
    expect(xs[1]).toBeLessThan(xs[2]!);
    expect(xs[2]).toBeLessThan(xs[3]!);
  });

  it('lays out a graph with no root by starting at node 0', () => {
    const pos = hierarchicalDagLayout([[1], [2], [0]], 300, 200, 30);
    expect(pos).toEqual([
      [30, 100],
      [150, 100],
      [270, 100],
    ]);
    // A self-loop does not stop its node from being a root.
    expect(hierarchicalDagLayout([[0, 1], []], 300, 200, 30)).toEqual([
      [30, 100],
      [270, 100],
    ]);
  });

  it('isolates marker defs and keyframe ids across multiple GraphBoard instances', () => {
    const html = renderToStaticMarkup(
      <div>
        <GraphBoard adj={[[1], []]} pos={[[20, 20], [80, 20]]} nodeClass={() => 'n'} directed />
        <GraphBoard adj={[[1], []]} pos={[[20, 20], [80, 20]]} nodeClass={() => 'n'} directed />
      </div>,
    );
    const markerIds = [...html.matchAll(/<marker id="([^"]+)"/g)].map((m) => m[1]);
    expect(markerIds.length).toBeGreaterThanOrEqual(2);
    expect(new Set(markerIds).size).toBe(markerIds.length);
  });
});
