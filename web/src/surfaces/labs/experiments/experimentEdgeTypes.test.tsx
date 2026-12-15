/**
 * @vitest-environment happy-dom
 */
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { AlgorithmKind } from './algorithms/components/algorithmScenes';
import { buildAlgorithmScene } from './algorithms/components/algorithmScenes';
import { DesignMiniCanvas } from './design/components/DesignMiniCanvas';
import { DESIGN_PROBLEMS } from '@/content/designProblems';

const reactFlowEdgeTypes = vi.hoisted(() => vi.fn());

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    ReactFlow: ({ edges = [] }: { edges?: Array<{ type?: string }> }) => {
      reactFlowEdgeTypes(edges.map((edge) => edge.type));
      return null;
    },
    ReactFlowProvider: ({ children }: { children: ReactNode }) => children,
  };
});

describe('experiment edge types', () => {
  it('uses React Flow default Bezier edges in every algorithm scene', () => {
    const kinds: AlgorithmKind[] = [
      'heap',
      'shortest-path',
      'dynamic-programming',
      'duplicate-missing',
      'floyd-duplicate',
    ];

    for (const kind of kinds) {
      const edges = buildAlgorithmScene(kind, 0).edges;
      expect(edges.length).toBeGreaterThan(0);
      expect(edges.every((edge) => edge.type === 'default')).toBe(true);
    }
  });

  it('uses the same built-in edge type in design motion canvases', () => {
    render(<DesignMiniCanvas problem={DESIGN_PROBLEMS[0]!} step={0} running={false} />);

    expect(reactFlowEdgeTypes).toHaveBeenCalledWith(['default', 'default', 'default', 'default']);
  });
});
