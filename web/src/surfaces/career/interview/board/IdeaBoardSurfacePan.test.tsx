/** @vitest-environment happy-dom */
import { Profiler } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { addIdeaNote } from './ideaBoardDocument';

// Each chrome module's own memoised component, its body counted. A component
// that is not memoised has no inner `type` to count and fails to render.
const { renders, counted } = vi.hoisted(() => {
  const renders = { tabs: 0, overlay: 0, rail: 0, commits: 0 };
  const counted = <T,>(component: T, key: 'tabs' | 'overlay' | 'rail'): T => {
    const inner = (component as { type: (props: object) => unknown }).type;
    return {
      ...component,
      type: (props: object) => {
        renders[key]++;
        return inner(props);
      },
    } as T;
  };
  return { renders, counted };
});
vi.mock('./IdeaBoardPageTabs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./IdeaBoardPageTabs')>();
  return { ...actual, IdeaBoardPageTabs: counted(actual.IdeaBoardPageTabs, 'tabs') };
});
vi.mock('./IdeaBoardCollab', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./IdeaBoardCollab')>();
  return { ...actual, IdeaBoardCollabOverlay: counted(actual.IdeaBoardCollabOverlay, 'overlay') };
});
vi.mock('./IdeaBoardToolRail', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./IdeaBoardToolRail')>();
  return { ...actual, IdeaBoardToolRail: counted(actual.IdeaBoardToolRail, 'rail') };
});
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { id: 'host-1', name: 'Host' },
    players: [],
    session: { boardTitle: 'Pan', boardPurpose: 'study' },
    isHost: false,
  }),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/content/catalogStore', () => ({
  subscribeCatalog: () => () => {},
  isLiveCatalogReady: () => true,
  useLiveCatalog: () => ({ items: [], getItem: () => undefined }),
  getLiveCatalog: () => ({ items: [], getItem: () => undefined }),
}));

const frame = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

describe('ideas board chrome while the camera moves', () => {
  it('leaves the page tabs, collab overlay and tool rail alone on pan frames', async () => {
    const doc = new Y.Doc();
    for (let i = 0; i < 6; i++) addIdeaNote(doc, { x: i * 260, y: 0 }, 'Host', null);
    render(
      <Profiler id="board" onRender={() => renders.commits++}>
        <YjsCollabProvider
          value={{
            doc,
            synced: true,
            mode: 'transport',
            status: 'connected',
            retry: vi.fn(),
            mirrorSnapshots: vi.fn(),
            writeGraph: vi.fn(),
          }}
        >
          <IdeaBoardSurface canEdit />
        </YjsCollabProvider>
      </Profiler>,
    );
    await frame();
    // All three are on screen.
    expect(renders.tabs).toBeGreaterThan(0);
    expect(renders.overlay).toBeGreaterThan(0);
    expect(renders.rail).toBeGreaterThan(0);
    const world = document.querySelector<HTMLElement>('.idea-board__world')!;
    const before = world.style.transform;
    Object.assign(renders, { tabs: 0, overlay: 0, rail: 0, commits: 0 });

    const stage = document.querySelector<HTMLElement>('.idea-board__stage')!;
    const pointerId = 7;
    fireEvent.pointerDown(stage, { button: 0, pointerId, clientX: 600, clientY: 400 });
    for (let i = 1; i <= 10; i++) {
      fireEvent.pointerMove(window, { pointerId, clientX: 600 - i * 20, clientY: 400 - i * 7 });
      await frame();
    }
    fireEvent.pointerUp(window, { pointerId, clientX: 400, clientY: 330 });
    await frame();

    expect(world.style.transform).not.toBe(before);
    expect(renders.commits).toBeGreaterThanOrEqual(10);
    expect(renders).toMatchObject({ tabs: 0, overlay: 0, rail: 0 });
  });
});
