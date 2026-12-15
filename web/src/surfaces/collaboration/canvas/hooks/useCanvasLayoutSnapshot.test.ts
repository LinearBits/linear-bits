/**
 * @vitest-environment happy-dom
 *
 * The layout snapshot used to rewrite the whole multi-canvas layout store on
 * every `nodes` change — per keystroke in a solo code/notes panel (the sub-doc
 * lives on node data) and per pointermove while resizing — though the bytes
 * written only move when a panel's geometry or presence does.
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProblemPlugin } from '@/core';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { Saved } from './useCanvasLayoutPersistence';
import { useCanvasLayoutSnapshot } from './useCanvasLifecycle';

const KEY = 'standalone:canvas';

function panel(id: string, x: number, extra: Partial<PanelFlowNode> = {}): PanelFlowNode {
  return { id, type: 'panel', position: { x, y: 0 }, data: { kind: id, title: id }, ...extra };
}

function setup(initial: PanelFlowNode[]) {
  const persist = vi.fn();
  const plugin = {} as ProblemPlugin<any, any>;
  const layoutRef = { current: {} as Record<string, Saved> };
  const removedRef = { current: {} as Record<string, Set<string>> };
  const removedEdgesRef = { current: {} as Record<string, Set<string>> };
  const builtKeyRef = { current: KEY };
  const hook = renderHook(
    ({ nodes }: { nodes: PanelFlowNode[] }) =>
      useCanvasLayoutSnapshot({
        nodes,
        key: KEY,
        builtKeyRef,
        isCollaborating: false,
        plugin,
        mode: 'learn',
        standalone: true,
        layoutRef,
        removedRef,
        removedEdgesRef,
        persist,
      }),
    { initialProps: { nodes: initial } },
  );
  return { ...hook, persist, layoutRef, removedRef, removedEdgesRef };
}

describe('useCanvasLayoutSnapshot', () => {
  it('skips the write when only non-layout node data changed', () => {
    const notes = panel('notes', 40);
    const { rerender, persist } = setup([notes]);
    expect(persist).toHaveBeenCalledTimes(1);

    // A solo keystroke: a new node object carrying a new sub-doc, same geometry.
    rerender({ nodes: [{ ...notes, data: { ...notes.data, subDoc: { text: 'a' } } as never }] });
    rerender({ nodes: [{ ...notes, selected: true }] });
    expect(persist).toHaveBeenCalledTimes(1);

    rerender({ nodes: [panel('notes', 90)] });
    expect(persist).toHaveBeenCalledTimes(2);
  });

  it('rewrites when another writer dropped the entry, even if the layout is unchanged', () => {
    const notes = panel('notes', 40);
    const { rerender, persist, layoutRef } = setup([notes]);
    delete layoutRef.current[KEY]; // what organize / auto-restore do before re-seeding

    rerender({ nodes: [{ ...notes }] });

    expect(persist).toHaveBeenCalledTimes(2);
    expect(layoutRef.current[KEY]?.notes?.position).toEqual({ x: 40, y: 0 });
  });

  it('still writes an edge deletion that its own handler left unpersisted', () => {
    const notes = panel('notes', 40);
    const { rerender, persist, removedEdgesRef } = setup([notes]);
    expect(persist).toHaveBeenCalledTimes(1);

    // onEdgesDelete only mutates the ref; the next nodes change used to carry it.
    (removedEdgesRef.current[KEY] ??= new Set()).add('e-shell');
    rerender({ nodes: [{ ...notes, selected: true }] });
    expect(persist).toHaveBeenCalledTimes(2);

    rerender({ nodes: [{ ...notes, selected: false }] });
    expect(persist).toHaveBeenCalledTimes(2);
  });

  it('holds mid-resize frames and persists once when the resize settles', () => {
    const notes = panel('notes', 40);
    const { rerender, persist, layoutRef } = setup([notes]);

    rerender({ nodes: [{ ...notes, width: 300, resizing: true }] });
    rerender({ nodes: [{ ...notes, width: 320, resizing: true }] });
    expect(persist).toHaveBeenCalledTimes(1);

    rerender({ nodes: [{ ...notes, width: 320, resizing: false }] });
    expect(persist).toHaveBeenCalledTimes(2);
    expect(layoutRef.current[KEY]?.notes?.width).toBe(320);
  });

  it('persists chrome and parenting changes while ignoring content edits', () => {
    const notes = panel('notes', 40, {
      data: {
        kind: 'notes',
        title: 'notes',
        layoutSlots: ['child', null],
        style: { fill: 'mint' },
      },
    });
    const { rerender, persist, layoutRef } = setup([notes]);

    rerender({
      nodes: [
        {
          ...notes,
          data: {
            ...notes.data,
            subDoc: { nodeId: 'notes', kind: 'collab-code', rev: 1, payload: { text: 'edited' } },
          },
        },
      ],
    });
    expect(persist).toHaveBeenCalledTimes(1);

    rerender({
      nodes: [
        {
          ...notes,
          parentId: 'group',
          data: { ...notes.data, layoutSlots: ['child', 'other'], style: { fill: 'blue' } },
        },
      ],
    });
    expect(persist).toHaveBeenCalledTimes(2);
    expect(layoutRef.current[KEY]?.notes).toMatchObject({
      parentId: 'group',
      layoutSlots: ['child', 'other'],
      style: { fill: 'blue' },
    });
  });

  it('writes the revisited canvas without keeping snapshots for older keys', () => {
    const persist = vi.fn();
    const plugin = {} as ProblemPlugin<any, any>;
    const layoutRef = { current: {} as Record<string, Saved> };
    const removedRef = { current: {} as Record<string, Set<string>> };
    const removedEdgesRef = { current: {} as Record<string, Set<string>> };
    const builtKeyRef = { current: KEY };
    const { rerender } = renderHook(
      ({ key, nodes }: { key: string; nodes: PanelFlowNode[] }) => {
        builtKeyRef.current = key;
        useCanvasLayoutSnapshot({
          nodes,
          key,
          builtKeyRef,
          isCollaborating: false,
          plugin,
          mode: 'learn',
          standalone: true,
          layoutRef,
          removedRef,
          removedEdgesRef,
          persist,
        });
      },
      { initialProps: { key: KEY, nodes: [panel('notes', 40)] } },
    );
    const otherKey = 'other:canvas';
    rerender({ key: otherKey, nodes: [panel('notes', 90)] });
    rerender({ key: KEY, nodes: [panel('notes', 40)] });

    expect(persist).toHaveBeenCalledTimes(3);
    expect(layoutRef.current[KEY]?.notes?.position.x).toBe(40);
    expect(layoutRef.current[otherKey]?.notes?.position.x).toBe(90);
  });
});
