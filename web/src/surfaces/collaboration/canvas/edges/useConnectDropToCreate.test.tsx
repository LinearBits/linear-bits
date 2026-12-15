/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import type { Edge, FinalConnectionState, Node } from '@xyflow/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markRemoteCanvasGraph } from '@/surfaces/collaboration/collab/sync/remoteCanvasGraph';
import {
  useConnectDropToCreate,
  type UseConnectDropToCreateOptions,
} from './useConnectDropToCreate';

const node = (id: string, x = 0, y = 0): Node => ({ id, position: { x, y }, data: {} });
const BASE = [node('a'), node('b', 400)];
const DROP = { x: 300, y: 200 };

function pane(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'react-flow__pane';
  document.body.appendChild(el);
  return el;
}

const dragEnd = (over: Partial<FinalConnectionState> = {}) =>
  ({
    isValid: false,
    toHandle: null,
    fromNode: { id: 'a' },
    fromHandle: { id: 'out', type: 'source' },
    ...over,
  }) as unknown as FinalConnectionState;

function mouseUpOn(target: Element) {
  const event = new MouseEvent('mouseup', { clientX: DROP.x, clientY: DROP.y });
  Object.defineProperty(event, 'target', { value: target });
  return event;
}

function setup(overrides: Partial<UseConnectDropToCreateOptions> = {}) {
  const openCommandMenu = vi.fn();
  const onConnect = vi.fn();
  const base: UseConnectDropToCreateOptions = {
    enabled: true,
    nodes: BASE,
    edges: [] as Edge[],
    isReconnecting: () => false,
    // Flow space = screen space here, so the pick lands exactly at the drop.
    screenToFlowPosition: (p) => p,
    openCommandMenu,
    menuOpen: false,
    onConnect,
    ...overrides,
  };
  const hook = renderHook((p: UseConnectDropToCreateOptions) => useConnectDropToCreate(p), {
    initialProps: base,
  });
  const update = (patch: Partial<UseConnectDropToCreateOptions>) => {
    Object.assign(base, patch);
    hook.rerender({ ...base });
  };
  return { ...hook, update, openCommandMenu, onConnect };
}

describe('useConnectDropToCreate', () => {
  let paneEl: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    paneEl = pane();
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('opens the add menu at the drop and wires the panel picked from it', () => {
    const t = setup();
    act(() => t.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    expect(t.openCommandMenu).toHaveBeenCalledWith(DROP);
    t.update({ menuOpen: true });
    t.update({ nodes: [...BASE, node('new', DROP.x, DROP.y)], menuOpen: false });
    expect(t.onConnect).toHaveBeenCalledWith({
      source: 'a',
      sourceHandle: 'out',
      target: 'new',
      targetHandle: null,
    });
  });

  it('wires the pick as the source when the drag started from an input port', () => {
    const t = setup();
    const fromInput = dragEnd({ fromHandle: { id: 'in', type: 'target' } as never });
    act(() => t.result.current.onConnectEnd(mouseUpOn(paneEl), fromInput));
    t.update({ menuOpen: true });
    t.update({ nodes: [...BASE, node('new', DROP.x, DROP.y)] });
    expect(t.onConnect).toHaveBeenCalledWith({
      source: 'new',
      sourceHandle: null,
      target: 'a',
      targetHandle: 'in',
    });
  });

  it('never opens for a reconnect, a drop on a port, a valid drop or a drop off the pane', () => {
    const t = setup({ isReconnecting: () => true });
    act(() => t.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    t.update({ isReconnecting: () => false });
    act(() => t.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd({ isValid: true })));
    act(() => t.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd({ toHandle: {} as never })));
    act(() => t.result.current.onConnectEnd(mouseUpOn(document.body), dragEnd()));
    t.update({ enabled: false });
    act(() => t.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    expect(t.openCommandMenu).not.toHaveBeenCalled();
  });

  it('hit-tests the drop point, so a touch that ends on the pane counts', () => {
    const handle = document.createElement('div');
    const spy = vi.spyOn(document, 'elementFromPoint').mockReturnValue(paneEl);
    const t = setup();
    act(() => t.result.current.onConnectEnd(mouseUpOn(handle), dragEnd()));
    expect(t.openCommandMenu).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('ignores a peer’s panel that lands meanwhile, then wires the real pick', () => {
    const t = setup();
    act(() => t.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    t.update({ menuOpen: true });
    const remote = [...BASE, node('peer', DROP.x, DROP.y)];
    markRemoteCanvasGraph(remote);
    t.update({ nodes: remote });
    expect(t.onConnect).not.toHaveBeenCalled();
    t.update({ nodes: [...remote, node('mine', DROP.x, DROP.y)] });
    expect(t.onConnect).toHaveBeenCalledWith(expect.objectContaining({ target: 'mine' }));
  });

  it('wires nothing for a multi-panel add, a far-away panel, a lost origin or a lock', () => {
    const multi = setup();
    act(() => multi.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    multi.update({ menuOpen: true });
    multi.update({ nodes: [...BASE, node('x', DROP.x, DROP.y), node('y', DROP.x, DROP.y)] });
    expect(multi.onConnect).not.toHaveBeenCalled();

    const far = setup();
    act(() => far.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    far.update({ menuOpen: true });
    far.update({ nodes: [...BASE, node('restored', 2000, 2000)] });
    expect(far.onConnect).not.toHaveBeenCalled();

    const gone = setup();
    act(() => gone.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    gone.update({ menuOpen: true });
    gone.update({ nodes: [node('b', 400), node('new', DROP.x, DROP.y)] });
    expect(gone.onConnect).not.toHaveBeenCalled();

    const locked = setup();
    act(() => locked.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    locked.update({ menuOpen: true, enabled: false });
    locked.update({ nodes: [...BASE, node('new', DROP.x, DROP.y)] });
    expect(locked.onConnect).not.toHaveBeenCalled();
  });

  it('forgets the wire when the menu closes without a pick', () => {
    const t = setup();
    act(() => t.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    t.update({ menuOpen: true });
    t.update({ menuOpen: false });
    act(() => vi.advanceTimersByTime(400));
    t.update({ nodes: [...BASE, node('later', DROP.x, DROP.y)] });
    expect(t.onConnect).not.toHaveBeenCalled();
  });

  it('does not double-wire a pair the panel’s own insertion already wired', () => {
    const t = setup();
    act(() => t.result.current.onConnectEnd(mouseUpOn(paneEl), dragEnd()));
    t.update({ menuOpen: true });
    t.update({
      nodes: [...BASE, node('new', DROP.x, DROP.y)],
      edges: [{ id: 'auto', source: 'a', target: 'new' }],
    });
    expect(t.onConnect).not.toHaveBeenCalled();
  });
});
