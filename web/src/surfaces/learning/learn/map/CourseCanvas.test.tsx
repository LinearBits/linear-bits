/** @vitest-environment happy-dom */
import { useStoreApi } from '@xyflow/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CourseCanvas, CourseCanvasGraph, type CourseFlowNode } from './CourseCanvas';

afterEach(cleanup);

function MeasureTopic() {
  const store = useStoreApi<CourseFlowNode>();
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() =>
        store
          .getState()
          .triggerNodeChanges([
            { id: 'arrays', type: 'dimensions', dimensions: { width: 224, height: 98 } },
          ])
      }
    >
      Measure topic
    </button>
  );
}

function TopicCanvas({ title, onOpen }: { title: string; onOpen: () => void }) {
  return (
    <CourseCanvas>
      <MeasureTopic />
      <CourseCanvasGraph
        viewKey="arrays"
        edges={[]}
        nodes={[
          {
            id: 'arrays',
            type: 'courseNode',
            position: { x: 0, y: 0 },
            data: { ariaLabel: title, label: title, onActivate: onOpen, testId: 'arrays-topic' },
          },
        ]}
      />
    </CourseCanvas>
  );
}

it('retains measured topic geometry and the current action when the graph republishes', () => {
  const originalAction = vi.fn();
  const updatedAction = vi.fn();
  const { container, rerender } = render(<TopicCanvas title="Arrays" onOpen={originalAction} />);
  fireEvent.click(screen.getByRole('button', { name: 'Measure topic' }));

  const miniNode = () => container.querySelector('.react-flow__minimap-node');
  expect(miniNode()?.getAttribute('width')).toBe('224');
  expect(miniNode()?.getAttribute('height')).toBe('98');

  rerender(<TopicCanvas title="Arrays · 2 solved" onOpen={updatedAction} />);

  expect(miniNode()?.getAttribute('width')).toBe('224');
  expect(miniNode()?.getAttribute('height')).toBe('98');
  const topic = screen.getByRole('button', { name: 'Arrays · 2 solved' });
  expect(topic.closest<HTMLElement>('.react-flow__node')?.style.visibility).toBe('visible');
  fireEvent.click(topic);
  expect(updatedAction).toHaveBeenCalledOnce();
  expect(originalAction).not.toHaveBeenCalled();
});
