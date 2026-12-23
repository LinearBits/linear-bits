/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LABS } from '@/surfaces/learning/learn/map/labsCourse';
import type { MapCardFlowNode, MapGraph } from '@/domain/learn/mapTypes';

vi.mock('@/surfaces/learning/learn/map/CourseGridBoard', () => ({
  CourseGridBoard: ({
    graph,
    onOpenNode,
  }: {
    graph: MapGraph;
    onOpenNode: (node: MapCardFlowNode) => void;
  }) => (
    <div>
      {graph.nodes.map((node) => (
        <button
          tabIndex={0}
          key={node.id}
          type="button"
          onClick={() => onOpenNode(node as MapCardFlowNode)}
        >
          {node.data.title}
        </button>
      ))}
    </div>
  ),
}));

vi.mock('@/surfaces/learning/learn/map/MapChrome', () => ({
  MapChrome: () => null,
}));

import { ExperimentHubPage } from './ExperimentHubPage';

describe('ExperimentHubPage', () => {
  it('opens every registered Experiment project from the board', () => {
    const onOpenLab = vi.fn();
    render(<ExperimentHubPage onBack={vi.fn()} onOpenLab={onOpenLab} />);

    LABS.forEach((lab) => {
      fireEvent.click(screen.getByRole('button', { name: lab.title }));
      expect(onOpenLab).toHaveBeenLastCalledWith(lab.id);
    });
    expect(onOpenLab).toHaveBeenCalledTimes(LABS.length);
  });
});
