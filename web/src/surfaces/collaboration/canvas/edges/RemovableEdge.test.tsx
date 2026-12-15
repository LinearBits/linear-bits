/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MarkerType, Position, type Edge, type EdgeProps } from '@xyflow/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemovableEdge } from './RemovableEdge';
import { EdgeEditableContext, EdgeFocusContext, EdgeFocusStore } from './edgeContext';

const updateEdge = vi.fn();
const deleteElements = vi.fn(() => Promise.resolve({ deletedNodes: [], deletedEdges: [] }));
let editable = true;

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  return {
    ...actual,
    useReactFlow: () => ({ deleteElements, updateEdge }),
    useStore: (select: (s: unknown) => unknown) =>
      select({ edgesReconnectable: editable, nodeLookup: new Map() }),
    // Both portal out of the SVG into the HTML label layer, as React Flow's do.
    EdgeLabelRenderer: ({ children }: { children: ReactNode }) =>
      createPortal(children, document.body),
    EdgeToolbar: ({ children }: { children: ReactNode }) => createPortal(children, document.body),
  };
});

function props(extra: Partial<EdgeProps> = {}): EdgeProps {
  return {
    id: 'e1',
    source: 'a',
    target: 'b',
    sourceX: 0,
    sourceY: 0,
    targetX: 200,
    targetY: 120,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    data: { label: '·', pathType: 'bezier' },
    style: { stroke: 'var(--edge)', strokeWidth: 1.5 },
    ...extra,
  } as EdgeProps;
}

const draw = (extra: Partial<EdgeProps> = {}, wrap = (n: ReactNode) => n) =>
  render(<>{wrap(<svg>{<RemovableEdge {...props(extra)} />}</svg>)}</>);

const pathD = (container: HTMLElement) =>
  container.querySelector('.removable-edge__path')?.getAttribute('d') ?? '';

/** Run the updater RemovableEdge handed to `updateEdge` on `edge`. */
function applyLastUpdate(edge: Edge): { next: Edge; options: unknown } {
  const [, update, options] = updateEdge.mock.calls.at(-1) as [string, (e: Edge) => Edge, unknown];
  return { next: update(edge), options };
}

afterEach(() => {
  updateEdge.mockReset();
  editable = true;
});

describe('RemovableEdge drawing', () => {
  it('draws a bezier by default and an unknown path type as rounded steps, as before', () => {
    expect(pathD(draw({ data: { label: '·' } }).container)).toContain('C');
    expect(pathD(draw({ data: { label: '·', pathType: 'mystery' } }).container)).not.toContain('C');
  });

  it('shows a stored label as is, however long', () => {
    const long = 'x'.repeat(90);
    draw({ data: { label: long } });
    expect(screen.getByText(long)).toBeTruthy();
  });

  it('glows in the colour of a teammate who has the wire selected', () => {
    const store = new EdgeFocusStore();
    const { container } = draw({}, (n) => (
      <EdgeFocusContext.Provider value={store}>{n}</EdgeFocusContext.Provider>
    ));
    expect(container.querySelector('.removable-edge__peer')).toBeNull();
    act(() => store.setPeerSelections([{ color: '#0090ff', selection: ['edge:e1', 'n1'] }]));
    const halo = container.querySelector<SVGPathElement>('.removable-edge__peer');
    expect(halo?.style.stroke).toBe('#0090ff');
    act(() => store.setPeerSelections([]));
    expect(container.querySelector('.removable-edge__peer')).toBeNull();
  });
});

describe('RemovableEdge toolbar', () => {
  it('opens for an editor on a selected wire, never for a read-only seat', () => {
    draw({ selected: true });
    expect(screen.getByRole('toolbar', { name: 'Connection style' })).toBeTruthy();
    editable = false;
    draw({ id: 'e2', selected: true });
    expect(screen.getAllByRole('toolbar')).toHaveLength(1);
  });

  it('offers no toolbar or label editing while presenting', () => {
    const { container } = draw({ selected: true }, (n) => (
      <EdgeEditableContext.Provider value={false}>{n}</EdgeEditableContext.Provider>
    ));
    expect(screen.queryByRole('toolbar')).toBeNull();
    fireEvent.doubleClick(container.querySelector('.react-flow__edge-interaction')!);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('opens only on the one selected wire when several are selected', () => {
    const store = new EdgeFocusStore();
    const wrap = (n: ReactNode) => (
      <EdgeFocusContext.Provider value={store}>{n}</EdgeFocusContext.Provider>
    );
    act(() =>
      store.setEdges([
        { id: 'e1', source: 'a', target: 'b', selected: true },
        { id: 'e2', source: 'b', target: 'c', selected: true },
      ]),
    );
    draw({ selected: true }, wrap);
    expect(screen.queryByRole('toolbar')).toBeNull();
    act(() => store.setEdges([{ id: 'e1', source: 'a', target: 'b', selected: true }]));
    expect(screen.getByRole('toolbar')).toBeTruthy();
  });

  it('replaces the edge, so turning arrows off really removes both markers', () => {
    draw({ selected: true, markerEnd: 'url(#end)', markerStart: 'url(#start)' });
    fireEvent.click(screen.getByRole('button', { name: 'Arrows at both ends' }));
    const marker = { type: MarkerType.ArrowClosed, color: 'var(--edge)' };
    const { next, options } = applyLastUpdate({
      id: 'e1',
      source: 'a',
      target: 'b',
      markerEnd: marker,
      markerStart: marker,
      data: { label: '·' },
    });
    expect(options).toEqual({ replace: true });
    expect(next.data).toMatchObject({ arrow: 'none' });
    expect(next).not.toHaveProperty('markerEnd');
    expect(next).not.toHaveProperty('markerStart');
  });

  it('closes on Escape by deselecting the wire', () => {
    draw({ selected: true });
    fireEvent.keyDown(screen.getByRole('toolbar'), { key: 'Escape' });
    expect(updateEdge).toHaveBeenCalledWith('e1', { selected: false });
  });

  it('hands focus back to the wire when Escape closes the toolbar', () => {
    renderInWire({ selected: true });
    const button = screen.getByRole('button', { name: 'Edit label' });
    button.focus();
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(document.activeElement).toBe(screen.getByTestId('wire'));
  });
});

/** The edge inside a focusable wrapper, as React Flow's EdgeWrapper draws it. */
const renderInWire = (extra: Partial<EdgeProps> = {}) =>
  render(
    <svg>
      <g className="react-flow__edge" tabIndex={0} data-testid="wire">
        <RemovableEdge {...props(extra)} />
      </g>
    </svg>,
  );

describe('RemovableEdge label editing', () => {
  const openEditor = (container: HTMLElement) => {
    fireEvent.doubleClick(container.querySelector('.react-flow__edge-interaction')!);
    return screen.getByRole('textbox', { name: 'Connection label' });
  };

  it('saves once on Enter, even if a blur follows', () => {
    const { container } = draw();
    const input = openEditor(container);
    fireEvent.change(input, { target: { value: '  calls  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(updateEdge).toHaveBeenCalledTimes(1);
    expect(applyLastUpdate({ id: 'e1', source: 'a', target: 'b' }).next.data).toMatchObject({
      label: 'calls',
    });
  });

  it('leaves the Enter and Escape that end an IME composition to the IME', () => {
    const { container } = draw();
    const input = openEditor(container);
    fireEvent.change(input, { target: { value: 'よびだす' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(input, { key: 'Escape', keyCode: 229 });
    expect(updateEdge).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Connection label' })).toBe(input);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(applyLastUpdate({ id: 'e1', source: 'a', target: 'b' }).next.data).toMatchObject({
      label: 'よびだす',
    });
  });

  it('returns focus to the wire after Enter, but not after a click away', () => {
    const view = renderInWire();
    const wire = screen.getByTestId('wire');
    let input = openEditor(view.container);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(document.activeElement).toBe(wire);

    wire.blur();
    input = openEditor(view.container);
    fireEvent.blur(input);
    expect(document.activeElement).not.toBe(wire);
  });

  it('discards on Escape, even if a blur follows', () => {
    const { container } = draw();
    const input = openEditor(container);
    fireEvent.change(input, { target: { value: 'nope' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.blur(input);
    expect(updateEdge).not.toHaveBeenCalled();
  });

  it('clears to the hidden label and never opens for a read-only seat', () => {
    const { container, unmount } = draw({ data: { label: 'old' } });
    const input = openEditor(container);
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(applyLastUpdate({ id: 'e1', source: 'a', target: 'b' }).next.data).toMatchObject({
      label: '·',
    });
    unmount();
    editable = false;
    const view = draw();
    fireEvent.doubleClick(view.container.querySelector('.react-flow__edge-interaction')!);
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('useCanvasEdgeConnection', () => {
  it('routes drop-to-delete through deleteElements and refreshes auto-labels on reconnect', async () => {
    const { renderHook } = await import('@testing-library/react');
    const { defaultEdgeOpts } = await import('@/lib/canvas/layoutPrefs');
    const { useCanvasEdgeConnection } = await import('./useCanvasEdgeConnection');
    deleteElements.mockClear();

    const nodes = [
      { id: 'a', type: 'panel', position: { x: 0, y: 0 }, data: { kind: 'a', title: 'Alpha' } },
      { id: 'b', type: 'effect', position: { x: 100, y: 0 }, data: { kind: 'b', title: 'Beta' } },
      { id: 'c', type: 'panel', position: { x: 200, y: 0 }, data: { kind: 'c', title: 'Gamma' } },
    ] as never;
    let currentEdges: Edge[] = [{ id: 'e-a-b', source: 'a', target: 'b', data: { label: 'in' } }];
    const setEdges = vi.fn((updater: Edge[] | ((prev: Edge[]) => Edge[])) => {
      currentEdges = typeof updater === 'function' ? updater(currentEdges) : updater;
    });

    const { result } = renderHook(() =>
      useCanvasEdgeConnection({
        nodes,
        edges: currentEdges,
        edgeOpts: defaultEdgeOpts,
        setEdges,
      }),
    );

    // Reconnect from effect node b ('in') to panel node c ('·') refreshes the auto-generated label:
    act(() => {
      result.current.onReconnectStart(null, currentEdges[0]!);
      result.current.onReconnect(currentEdges[0]!, {
        source: 'a',
        target: 'c',
        sourceHandle: null,
        targetHandle: null,
      });
      result.current.onReconnectEnd(null, currentEdges[0]!);
    });
    expect(deleteElements).not.toHaveBeenCalled();
    expect(currentEdges[0]?.data?.label).toBe('·');

    // Drop in empty space delegates deletion to deleteElements instead of raw setEdges:
    act(() => {
      result.current.onReconnectStart(null, currentEdges[0]!);
      result.current.onReconnectEnd(null, currentEdges[0]!);
    });
    expect(deleteElements).toHaveBeenCalledWith({ edges: [{ id: currentEdges[0]!.id }] });
  });
});
