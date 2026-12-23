/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PanelFlowNode } from '../nodes';

const recordEvent = vi.hoisted(() => vi.fn());
const recordCandidateInteraction = vi.hoisted(() => vi.fn());

vi.mock('@/surfaces/career/interview/console', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/career/interview/console')>(
    '@/surfaces/career/interview/console',
  );
  return {
    ...actual,
    recordEvent: (...args: unknown[]) => recordEvent(...args),
    recordCandidateInteraction: (...args: unknown[]) => recordCandidateInteraction(...args),
  };
});

vi.mock('@/surfaces/career/interview/console/panels/prep/PrepLinearFallback', () => ({
  useViewportBelow: () => false,
}));

import { useInterviewConsoleEffects } from './useInterviewConsoleEffects';

function node(kind: string, maximized = false): PanelFlowNode {
  return {
    id: kind,
    type: 'panel',
    position: { x: 0, y: 0 },
    data: { kind, title: kind, maximized },
  } as unknown as PanelFlowNode;
}

function makeOpts(
  overrides: Partial<Parameters<typeof useInterviewConsoleEffects>[0]> = {},
): Parameters<typeof useInterviewConsoleEffects>[0] {
  return {
    consoleMode: true,
    candidateView: false,
    prepMode: false,
    lock: false,
    canModifyCanvas: true,
    nodes: [node('whiteboard')],
    nodesInitialized: true,
    setNodes: vi.fn(),
    setViewport: vi.fn(),
    applyConsoleLayout: vi.fn(),
    applyConsoleLayoutRef: { current: vi.fn() },
    wrapperRef: { current: document.createElement('div') },
    prepModeRef: { current: false },
    collab: {
      isCollaborating: false,
      isHost: true,
      players: [],
      hostCandidateActivity: [],
    },
    ...overrides,
  };
}

describe('useInterviewConsoleEffects', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('records a panel focus event when a console channel is maximized', () => {
    const { rerender } = renderHook(
      (props: Parameters<typeof useInterviewConsoleEffects>[0]) =>
        useInterviewConsoleEffects(props),
      { initialProps: makeOpts({ nodes: [node('whiteboard', false)] }) },
    );

    rerender(makeOpts({ nodes: [node('whiteboard', true)] }));

    expect(recordEvent).toHaveBeenCalledWith(
      'panel',
      expect.stringMatching(/Focused/i),
      undefined,
      expect.objectContaining({ queryClient: expect.anything() }),
    );
  });

  it('records candidate join events for the host during collaboration', () => {
    const { rerender } = renderHook(
      (props: Parameters<typeof useInterviewConsoleEffects>[0]) =>
        useInterviewConsoleEffects(props),
      {
        initialProps: makeOpts({
          collab: {
            isCollaborating: true,
            isHost: true,
            players: [],
            hostCandidateActivity: [],
          },
        }),
      },
    );

    act(() => {
      rerender(
        makeOpts({
          collab: {
            isCollaborating: true,
            isHost: true,
            players: [{ id: 'g1', name: 'Alex', role: 'guest' }],
            hostCandidateActivity: [],
          },
        }),
      );
    });

    expect(recordCandidateInteraction).toHaveBeenCalledWith(
      'Alex joined the interview',
      expect.objectContaining({ dedupeKey: 'candidate-join:g1' }),
      expect.objectContaining({ queryClient: expect.anything() }),
    );
  });

  it('tracks only activity IDs still present in the host feed', () => {
    const activity = (id: string) => ({
      id,
      peerId: 'g1',
      peerName: 'Alex',
      kind: 'code' as const,
      at: 1,
    });
    const collab = (ids: string[]) => ({
      isCollaborating: true,
      isHost: true,
      players: [],
      hostCandidateActivity: ids.map(activity),
    });
    const { rerender } = renderHook(
      (props: Parameters<typeof useInterviewConsoleEffects>[0]) =>
        useInterviewConsoleEffects(props),
      { initialProps: makeOpts({ collab: collab(['a1', 'a2']) }) },
    );
    expect(recordCandidateInteraction).toHaveBeenCalledTimes(2);

    rerender(makeOpts({ collab: collab(['a2', 'a3']) }));
    expect(recordCandidateInteraction).toHaveBeenCalledTimes(3);
    rerender(makeOpts({ collab: collab(['a2', 'a3']) }));
    expect(recordCandidateInteraction).toHaveBeenCalledTimes(3);
    rerender(makeOpts({ collab: collab(['a1', 'a3']) }));
    expect(recordCandidateInteraction).toHaveBeenCalledTimes(4);
  });

  it('exposes docksVisible and prep drop capture', () => {
    const { result } = renderHook(() => useInterviewConsoleEffects(makeOpts()));
    expect(typeof result.current.docksVisible).toBe('boolean');
    expect(typeof result.current.onPrepDropCapture).toBe('function');
  });
});
