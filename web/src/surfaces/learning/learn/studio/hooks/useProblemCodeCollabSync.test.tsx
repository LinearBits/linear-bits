/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  CanvasCollabContext,
  CanvasSubDocsContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { CanvasSubDocsApi } from '@/surfaces/collaboration/collab/state/collabTypes';
import type { SubDocSnapshot } from '@/surfaces/collaboration/collab/protocol/subdocProtocol';
import { useProblemCodeCollabSync } from './useProblemCodeCollabSync';

function createSubDocsHarness(initial: Record<string, SubDocSnapshot> = {}) {
  let docs = { ...initial };
  const listeners = new Set<() => void>();
  const api: CanvasSubDocsApi = {
    getSubDocs: () => docs,
    subscribeSubDocs: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setSubDocs: vi.fn(),
    updateSubDocPayload: vi.fn((nodeId, kind, updater) => {
      const prev = docs[nodeId]?.payload ?? null;
      const nextPayload = updater(prev);
      docs = {
        ...docs,
        [nodeId]: { nodeId, kind, rev: 1, payload: nextPayload } as SubDocSnapshot,
      };
      listeners.forEach((fn) => fn());
    }),
    getSubDocCursors: () => ({}),
    subscribeSubDocCursors: () => () => {},
    emitSubDoc: vi.fn(),
    registerRelayFlush: () => () => {},
  };
  return {
    api,
    pushRemote: (nodeId: string, text: string) => {
      docs = {
        ...docs,
        [nodeId]: { nodeId, kind: 'collab-code', rev: 2, payload: { language: 'python', text } },
      };
      listeners.forEach((fn) => fn());
    },
  };
}

describe('useProblemCodeCollabSync', () => {
  it('syncs local edits to shared subdoc and applies remote code edits without echo', () => {
    const { api, pushRemote } = createSubDocsHarness();
    const onRemoteDraft = vi.fn();
    const collab = {
      isCollaborating: true,
      isHost: true,
      room: 'ROOM-1',
      role: 'host',
      session: { kind: 'collab', interviewRuntime: { locked: false } },
    } as unknown as CanvasCollabApi;

    const { result } = renderHook(
      ({ draft }) =>
        useProblemCodeCollabSync({
          itemId: 'two-sum',
          language: 'python',
          draft,
          enabled: true,
          onRemoteDraft,
        }),
      {
        initialProps: { draft: '' },
        wrapper: ({ children }) => (
          <CanvasCollabContext.Provider value={collab}>
            <CanvasSubDocsContext.Provider value={api}>{children}</CanvasSubDocsContext.Provider>
          </CanvasCollabContext.Provider>
        ),
      },
    );

    act(() => {
      result.current.broadcastDraft('def twoSum(): pass');
    });
    expect(api.updateSubDocPayload).toHaveBeenCalledTimes(1);
    expect(onRemoteDraft).not.toHaveBeenCalled();

    act(() => {
      pushRemote('problem-code:two-sum', 'def twoSum(nums, target): return []');
    });
    expect(onRemoteDraft).toHaveBeenCalledWith('def twoSum(nums, target): return []');
  });

  it('refuses outbound edits when viewer is a spectator or board is locked', () => {
    const { api } = createSubDocsHarness();
    const collab = {
      isCollaborating: true,
      isHost: false,
      room: 'ROOM-1',
      role: 'spectator',
      session: { kind: 'collab', interviewRuntime: { locked: false } },
    } as unknown as CanvasCollabApi;

    const { result } = renderHook(
      () =>
        useProblemCodeCollabSync({
          itemId: 'two-sum',
          language: 'python',
          draft: 'init',
          enabled: true,
          onRemoteDraft: vi.fn(),
        }),
      {
        wrapper: ({ children }) => (
          <CanvasCollabContext.Provider value={collab}>
            <CanvasSubDocsContext.Provider value={api}>{children}</CanvasSubDocsContext.Provider>
          </CanvasCollabContext.Provider>
        ),
      },
    );

    expect(result.current.readOnly).toBe(true);
    act(() => {
      result.current.broadcastDraft('blocked');
    });
    expect(api.updateSubDocPayload).not.toHaveBeenCalled();
  });
});
