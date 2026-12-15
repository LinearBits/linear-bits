/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import type { Node } from '@xyflow/react';
import { describe, expect, it, vi } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';

// The acme module requires billing, which this site config switches off.
vi.mock('@/platform/config/siteConfigContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/siteConfigContext')>()),
  useSiteConfig: () => ({ config: { featureFlags: { billing: false } }, configTrusted: true }),
}));

vi.mock('@/lib/extensions/installedPacks', async () => {
  const { defineModule } = await import('@linearbits/sdk');
  const { Compass } = await import('lucide-react');
  const acme = defineModule({
    id: 'acme',
    title: 'Acme',
    description: 'Acme board module.',
    icon: Compass,
    category: 'Workspace',
    scope: 'personal',
    backendModules: [],
    requires: ['billing'],
    panels: [
      {
        id: 'ext-acme-board',
        title: 'Acme board',
        category: 'Other',
        modes: ['visualize'],
        icon: Compass,
        size: { w: 320, estH: 200 },
        tier: 'standard',
        loadBody: async () => ({ default: () => null }),
      },
    ],
  });
  return {
    installedPluginPacks: [],
    inTreePlatformModules: [acme],
    isInstalledPackActive: (id: string, isFlagEnabled: (key: string) => boolean) =>
      id === 'billing' ? isFlagEnabled('billing') : id === acme.id && isFlagEnabled('billing'),
    packCourseNavigation: new Map(),
    packCoursesByPackId: new Map(),
    packTrackSections: new Map(),
  };
});

const { hideSwitchedOffExtensionPanels, useGatedExtensionPanels } =
  await import('./useGatedExtensionPanels');
const { useCanvasStageMenus } = await import('./useCanvasStageMenus');
const { useCanvasDeleteHandlers } = await import('./useCanvasDeleteHandlers');

const flags = (...on: string[]) => ({ isFlagEnabled: (key: string) => on.includes(key) });
const node = (id: string, kind: string): Node => ({
  id,
  position: { x: 0, y: 0 },
  data: { kind, title: kind },
});

describe('hideSwitchedOffExtensionPanels', () => {
  const nodes = [node('ext-acme-board', 'ext-acme-board'), node('code', 'code')];

  it('hides a restored extension panel while its module is off', () => {
    const shown = hideSwitchedOffExtensionPanels(nodes, flags());
    expect(shown.map((n) => [n.id, Boolean(n.hidden)])).toEqual([
      ['ext-acme-board', true],
      ['code', false],
    ]);
    expect(shown[1]).toBe(nodes[1]);
  });

  it('matches extra instances by their panel kind', () => {
    const [copy] = hideSwitchedOffExtensionPanels([node('acme-2', 'ext-acme-board')], flags());
    expect(copy?.hidden).toBe(true);
  });

  it('leaves the layout untouched while the module is on', () => {
    expect(hideSwitchedOffExtensionPanels(nodes, flags('billing'))).toBe(nodes);
  });

  it('takes a hidden panel out of reach, not just out of sight', () => {
    const [panel] = hideSwitchedOffExtensionPanels(
      [{ ...node('ext-acme-board', 'ext-acme-board'), selected: true }],
      flags(),
    );
    expect(panel).toMatchObject({
      hidden: true,
      selected: false,
      selectable: false,
      deletable: false,
      draggable: false,
      focusable: false,
    });
  });
});

/** The board as CanvasStage wires it: stored nodes, the gated view, and its menus. */
function renderBoard(stored: PanelFlowNode[]) {
  return renderHook(() => {
    const [storedNodes, setStoredNodes] = useState(stored);
    const [nodes, setNodes] = useGatedExtensionPanels(storedNodes, setStoredNodes);
    useCanvasStageMenus({
      wrapperRef: { current: null },
      focusNode: vi.fn(),
      fitView: vi.fn(),
      reset: vi.fn(),
      lock: false,
      setLock: vi.fn(),
      setMenu: vi.fn(),
      setNodes,
      recolorNode: vi.fn(),
      minimizeNode: vi.fn(),
      removeNode: vi.fn(),
      toggleNodeLock: vi.fn(),
      onCanvasSnap: vi.fn(),
      onFillCanvas: vi.fn(),
    });
    return { storedNodes, nodes, setNodes };
  });
}

describe('a switched-off panel on the board', () => {
  const stored = [
    node('ext-acme-board', 'ext-acme-board'),
    node('code', 'code'),
  ] as PanelFlowNode[];

  it('survives select-all + Delete and is not recorded as removed by the user', () => {
    const board = renderBoard(stored);
    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', metaKey: true, bubbles: true, cancelable: true }),
      );
    });
    const shown = board.result.current.nodes;
    expect(shown.map((n) => [n.id, n.selected])).toEqual([
      ['ext-acme-board', false],
      ['code', true],
    ]);

    // React Flow 12's Delete key removes the selected nodes that are deletable.
    const deleted = shown.filter((n) => n.selected && n.deletable !== false);
    expect(deleted.map((n) => n.id)).toEqual(['code']);
    const removedRef = { current: {} as Record<string, Set<string>> };
    const handlers = renderHook(() =>
      useCanvasDeleteHandlers({
        key: 'k',
        canModifyCanvas: true,
        removedRef,
        removedEdgesRef: { current: {} },
        suppressAutoRestoreForKey: vi.fn(),
      }),
    );
    handlers.result.current.onNodesDelete(deleted);
    expect([...(removedRef.current.k ?? [])]).toEqual(['code']);

    expect(board.result.current.storedNodes[0]).toBe(stored[0]);
  });

  it('drops writes that reach a hidden panel and never stores the gate', () => {
    const board = renderBoard(stored);
    act(() => {
      board.result.current.setNodes((nds) => nds.map((n) => ({ ...n, position: { x: 9, y: 9 } })));
    });
    let [panel, code] = board.result.current.storedNodes;
    expect(panel).toBe(stored[0]);
    expect(code?.position).toEqual({ x: 9, y: 9 });
    expect(code?.hidden).toBeUndefined();

    // A plain array built from the view goes through the same inverse.
    act(() => {
      board.result.current.setNodes(
        board.result.current.nodes.map((n) => ({ ...n, position: { x: 1, y: 1 } })),
      );
    });
    [panel, code] = board.result.current.storedNodes;
    expect(panel).toBe(stored[0]);
    expect(code?.position).toEqual({ x: 1, y: 1 });
    expect(board.result.current.nodes[0]?.hidden).toBe(true);
  });
});
