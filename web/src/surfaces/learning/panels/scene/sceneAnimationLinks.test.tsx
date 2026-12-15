// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SCENE_LOCUS_SCRUB_EVENT, sceneScrubTargets } from './sceneAnimationLinks';
import { SceneCardNodeBody } from './SceneCardNodeBody';
import { AnimationCardNodeBody } from '../animation/AnimationCardNodeBody';

const scene = (id: string, sceneId: string, extra: Record<string, unknown> = {}) => ({
  id,
  data: { kind: 'scene-card', title: 'Memory Scene', collapsed: false, sceneId, ...extra },
});
const animation = (id: string, problemId: string) => ({
  id,
  data: { kind: 'animation-card', title: 'Animation', collapsed: false, problemId },
});
const problem = (id: string, problemId: string) => ({
  id,
  data: { kind: 'problem-card', title: 'Problem', collapsed: false, problemId },
});
const edge = (source: string, target: string) => ({ id: `${source}->${target}`, source, target });

describe('sceneScrubTargets', () => {
  it('drives the animation cards wired to the scene first', () => {
    const nodes = [
      scene('s1', 'two-pointers'),
      scene('s2', 'binary-search'),
      animation('a1', 'binary-search'),
      animation('a2', 'prep-arrays-two-sum'),
    ];
    // a1 shows s2's problem, but s1 is wired to it: the edge is the stronger link.
    const edges = [edge('s1', 'a1'), edge('a2', 's2')];
    expect(sceneScrubTargets('s1', nodes, edges)).toEqual(['a1']);
    expect(sceneScrubTargets('s2', nodes, edges)).toEqual(['a2']);
  });

  it('falls back to the animation showing the scene problem', () => {
    const nodes = [
      scene('s1', 'binary-search'),
      scene('s2', 'linked-list-cycle'),
      problem('p2', 'two-sum'),
      animation('a1', 'binary-search'),
      animation('a2', 'linked-list-cycle'),
      // A legacy id is read as the animation it now opens.
      animation('a3', 'two-sum'),
    ];
    const edges = [edge('p2', 's2')];
    expect(sceneScrubTargets('s1', nodes, edges)).toEqual(['a1']);
    expect(sceneScrubTargets('s2', nodes, edges)).toEqual(['a2', 'a3']);
  });

  it('keeps driving every unclaimed animation when the scene has no link', () => {
    const lone = [scene('s1', 'two-pointers'), animation('a1', 'binary-search')];
    expect(sceneScrubTargets('s1', lone, [])).toEqual(['a1']);

    // …but never another scene's own card.
    const shared = [...lone, scene('s2', 'binary-search'), animation('a2', 'max-subarray-sum-k')];
    expect(sceneScrubTargets('s1', shared, [])).toEqual(['a2']);
  });

  it('says nothing when the scene is not on the board it was handed', () => {
    expect(sceneScrubTargets('missing', [animation('a1', 'binary-search')], [])).toBeNull();
  });
});

const board = vi.hoisted(() => ({
  nodes: [] as { id: string; data: Record<string, unknown> }[],
  edges: [] as { id: string; source: string; target: string }[],
}));

vi.mock('@/surfaces/collaboration/board', () => ({
  useBoard: () => ({
    setNodes: vi.fn(),
    getNodes: () => board.nodes,
    getEdges: () => board.edges,
  }),
}));

const frame = (caption: string) => ({
  move: { type: 'STEP', note: caption, caption },
  state: { nums: [1] },
});

vi.mock('@/core/registry', () => ({
  loadPlugin: vi.fn(async (id: string) => ({
    meta: { id, title: id },
    inputs: [{ id: 'a', label: 'a', value: { nums: [1] } }],
    record: () => [frame('first'), frame('second'), frame('third')],
    View: () => <div data-testid="mock-plugin-view" />,
  })),
}));

afterEach(cleanup);

describe('Memory Scene → Animation cross-talk', () => {
  it('lets each scene drive only its own animation card', async () => {
    board.nodes = [
      scene('scene-a', 'two-pointers'),
      scene('scene-b', 'sliding-window'),
      animation('anim-a', 'binary-search'),
      animation('anim-b', 'linked-list-cycle'),
    ];
    board.edges = [edge('scene-a', 'anim-a'), edge('scene-b', 'anim-b')];

    render(
      <>
        <div data-testid="scene-a">
          <SceneCardNodeBody id="scene-a" data={board.nodes[0]!.data as never} />
        </div>
        <div data-testid="scene-b">
          <SceneCardNodeBody id="scene-b" data={board.nodes[1]!.data as never} />
        </div>
        <div data-testid="anim-a">
          <AnimationCardNodeBody id="anim-a" data={board.nodes[2]!.data as never} />
        </div>
        <div data-testid="anim-b">
          <AnimationCardNodeBody id="anim-b" data={board.nodes[3]!.data as never} />
        </div>
      </>,
    );
    const animA = within(screen.getByTestId('anim-a'));
    const animB = within(screen.getByTestId('anim-b'));
    await waitFor(() => {
      expect(animA.getByText(/Step 1 of 3/)).toBeTruthy();
      expect(animB.getByText(/Step 1 of 3/)).toBeTruthy();
    });

    // Scene A to its middle locus: only its own card moves (to the middle frame).
    fireEvent.click(
      within(screen.getByTestId('scene-a')).getByRole('button', { name: /Next locus/i }),
    );
    await waitFor(() => expect(animA.getByText(/Step 2 of 3/)).toBeTruthy());
    expect(animB.getByText(/Step 1 of 3/)).toBeTruthy();

    // Scene B to its last locus: only its own card moves.
    const sceneB = within(screen.getByTestId('scene-b'));
    fireEvent.click(sceneB.getByRole('button', { name: /Next locus/i }));
    fireEvent.click(sceneB.getByRole('button', { name: /Next locus/i }));
    await waitFor(() => expect(animB.getByText(/Step 3 of 3/)).toBeTruthy());
    expect(animA.getByText(/Step 2 of 3/)).toBeTruthy();
  });

  it('follows a step that names no targets (an older scene, or one off its board) and skips one aimed elsewhere', async () => {
    board.nodes = [animation('anim-a', 'binary-search')];
    board.edges = [];
    render(<AnimationCardNodeBody id="anim-a" data={board.nodes[0]!.data as never} />);
    await waitFor(() => expect(screen.getByText(/Step 1 of 3/)).toBeTruthy());
    const scrub = (detail: Record<string, unknown>) =>
      act(() => {
        window.dispatchEvent(new CustomEvent(SCENE_LOCUS_SCRUB_EVENT, { detail }));
      });

    scrub({ sceneId: 'two-pointers', locusIndex: 2, totalLoci: 3 });
    await waitFor(() => expect(screen.getByText(/Step 3 of 3/)).toBeTruthy());

    scrub({ locusIndex: 0, totalLoci: 3, sourceId: 'scene-b', targetIds: ['anim-b'] });
    expect(screen.getByText(/Step 3 of 3/)).toBeTruthy();

    scrub({ locusIndex: 0, totalLoci: 3, sourceId: 'scene-a', targetIds: ['anim-a'] });
    await waitFor(() => expect(screen.getByText(/Step 1 of 3/)).toBeTruthy());
  });
});
