import { describe, expect, it } from 'vitest';
import {
  TOPOLOGY_CHAPTERS,
  connectedComponentCount,
  getTopologyScene,
  topologicalLayers,
} from './topologyAnatomyData';

describe('topology anatomy atlas', () => {
  it('keeps every nested canvas complete and internally connected', () => {
    expect(TOPOLOGY_CHAPTERS).toHaveLength(5);
    for (const chapter of TOPOLOGY_CHAPTERS) {
      const nodeIds = new Set(chapter.nodes.map((node) => node.id));
      expect(nodeIds.size).toBe(chapter.nodes.length);
      expect(chapter.description.length).toBeGreaterThan(80);
      expect(chapter.takeaway.length).toBeGreaterThan(20);
      expect(chapter.terms.length).toBeGreaterThanOrEqual(5);
      for (const edge of chapter.edges) {
        expect(nodeIds.has(edge.source)).toBe(true);
        expect(nodeIds.has(edge.target)).toBe(true);
      }
    }
  });

  it('exposes topological layers for the DAG and rejects the cycle', () => {
    const dag = getTopologyScene('structures', { cycleEnabled: false });
    const nodeIds = dag.nodes.map((node) => node.id);
    expect(topologicalLayers(nodeIds, dag.edges)).toEqual([
      ['structure-a'],
      ['structure-b', 'structure-c'],
      ['structure-d'],
      ['structure-e'],
      ['structure-f'],
    ]);

    const cyclic = getTopologyScene('structures', { cycleEnabled: true });
    expect(topologicalLayers(nodeIds, cyclic.edges)).toBeNull();
  });

  it('turns one system into two components when the bridge is cut', () => {
    const joined = getTopologyScene('components', { bridgeEnabled: true });
    const split = getTopologyScene('components', { bridgeEnabled: false });
    const nodeIds = joined.nodes.map((node) => node.id);
    expect(connectedComponentCount(nodeIds, joined.edges)).toBe(1);
    expect(connectedComponentCount(nodeIds, split.edges)).toBe(2);
  });
});
