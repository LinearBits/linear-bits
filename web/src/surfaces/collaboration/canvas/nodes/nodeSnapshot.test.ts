import { describe, expect, it } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { matchesSavedNodeLayout, snapNodeLayout } from './nodeSnapshot';

function panel(partial: Partial<PanelFlowNode> & Pick<PanelFlowNode, 'id'>): PanelFlowNode {
  return {
    type: 'panel',
    position: { x: 10, y: 20 },
    data: { kind: partial.id, title: partial.id },
    ...partial,
  };
}

describe('matchesSavedNodeLayout', () => {
  it('agrees with snapNodeLayout for every persisted field', () => {
    const nodes: PanelFlowNode[] = [
      panel({ id: 'notes', width: 320, height: 180 }),
      panel({ id: 'viz', width: 640, height: 400 }),
      panel({
        id: 'code',
        parentId: ' group ',
        data: {
          kind: 'code',
          title: 'code',
          layoutSlots: ['child', null],
          slotIndex: 1,
          collapsed: true,
          locked: true,
          snapFill: true,
          accent: 'mint',
          style: { fill: 'mint', opacity: 0.8 },
          subDoc: { nodeId: 'code', kind: 'collab-code', rev: 2, payload: 'edited' },
        },
      }),
    ];

    for (const node of nodes) {
      expect(matchesSavedNodeLayout(node, snapNodeLayout(node))).toBe(true);
    }
  });

  it('ignores selection and sub-doc edits that snapNodeLayout does not persist', () => {
    const saved = snapNodeLayout(panel({ id: 'notes', width: 240 }));
    expect(
      matchesSavedNodeLayout(
        panel({
          id: 'notes',
          width: 240,
          selected: true,
          data: {
            kind: 'notes',
            title: 'notes',
            subDoc: { nodeId: 'notes', kind: 'collab-code', rev: 1, payload: 'typed' },
          },
        }),
        saved,
      ),
    ).toBe(true);
  });

  it('rejects geometry and chrome drift', () => {
    const base = panel({
      id: 'notes',
      width: 240,
      data: { kind: 'notes', title: 'notes', style: { fill: 'mint' } },
    });
    const saved = snapNodeLayout(base);
    expect(
      matchesSavedNodeLayout(panel({ id: 'notes', width: 240, position: { x: 99, y: 20 } }), saved),
    ).toBe(false);
    expect(matchesSavedNodeLayout(panel({ id: 'notes', width: 300 }), saved)).toBe(false);
    expect(
      matchesSavedNodeLayout(
        panel({
          id: 'notes',
          width: 240,
          data: { kind: 'notes', title: 'notes', collapsed: true },
        }),
        saved,
      ),
    ).toBe(false);
    expect(matchesSavedNodeLayout(base, undefined)).toBe(false);
  });

  it('persists a panel title only after someone renamed it', () => {
    expect(snapNodeLayout(panel({ id: 'notes' })).title).toBeUndefined();

    const renamed = panel({
      id: 'notes',
      data: { kind: 'notes', title: '  Hiring signals ', customTitle: true },
    });
    const saved = snapNodeLayout(renamed);
    expect(saved.title).toBe('Hiring signals');
    expect(matchesSavedNodeLayout(renamed, saved)).toBe(true);
    expect(
      matchesSavedNodeLayout(
        panel({ id: 'notes', data: { kind: 'notes', title: 'Notes', customTitle: true } }),
        saved,
      ),
    ).toBe(false);
  });
});
