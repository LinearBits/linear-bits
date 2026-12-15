import { describe, expect, it } from 'vitest';
import type { NodeProps } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { panelNodePropsAreEqual } from './panelNodePropsAreEqual';

function props(overrides: Partial<NodeProps<PanelFlowNode>> = {}): NodeProps<PanelFlowNode> {
  const data = { kind: 'editor', title: 'Input editor' } as PanelFlowNode['data'];
  return {
    id: 'editor',
    data,
    selected: false,
    dragging: false,
    width: 400,
    height: 320,
    positionAbsoluteX: 10,
    positionAbsoluteY: 20,
    zIndex: 0,
    type: 'panel',
    ...overrides,
  } as NodeProps<PanelFlowNode>;
}

describe('panelNodePropsAreEqual', () => {
  it('treats position-only updates as equal when not dragging', () => {
    const a = props();
    const b = { ...a, positionAbsoluteX: 99, positionAbsoluteY: 88 };
    expect(panelNodePropsAreEqual(a, b)).toBe(true);
  });

  it('re-renders while dragging when position changes', () => {
    const a = props({ dragging: true, positionAbsoluteX: 1 });
    const b = props({ dragging: true, positionAbsoluteX: 2 });
    expect(panelNodePropsAreEqual(a, b)).toBe(false);
  });

  it('re-renders when selection or data changes', () => {
    const base = props();
    expect(panelNodePropsAreEqual(base, props({ selected: true }))).toBe(false);
    expect(panelNodePropsAreEqual(base, props({ data: { ...base.data, title: 'x' } }))).toBe(false);
  });
});
