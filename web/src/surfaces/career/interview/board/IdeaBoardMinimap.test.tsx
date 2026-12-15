/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import {
  CanvasPresenceContext,
  type CanvasPresenceApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { IdeaBoardMinimap } from './IdeaBoardMinimap';
import type { Point, Rect } from './ideaBoardGeometry';

const NOTES = [
  { id: 'a', rect: { x: 0, y: 0, width: 240, height: 148 }, color: 'sun' as const },
  { id: 'b', rect: { x: 1600, y: 900, width: 240, height: 148 }, color: 'sky' as const },
];

function setup(view: Rect) {
  const onCenter = vi.fn<(point: Point) => void>();
  const props: ComponentProps<typeof IdeaBoardMinimap> = {
    notes: NOTES,
    sections: [],
    view,
    open: true,
    onToggle: vi.fn(),
    onCenter,
  };
  const { rerender } = render(<IdeaBoardMinimap {...props} />);
  const map = () => screen.getByRole('img', { name: /Board overview/ });
  const viewBox = () => document.querySelector('.idea-minimap__view')!;
  return { onCenter, map, viewBox, props, rerender };
}

describe('IdeaBoardMinimap', () => {
  it('keeps the projection fixed while dragging, so the view box follows the cursor', async () => {
    const { onCenter, map, viewBox, props, rerender } = setup({
      x: -200,
      y: -150,
      width: 400,
      height: 300,
    });
    fireEvent.pointerDown(map(), { pointerId: 1, clientX: 150, clientY: 90 });
    const target = onCenter.mock.calls[0]![0];
    const boxAtDown = viewBox().getAttribute('width');
    // The board recentres on the target: the view moves, which would rescale the map.
    const moved = { x: target.x - 1200, y: target.y - 900, width: 2400, height: 1800 };
    rerender(<IdeaBoardMinimap {...props} view={moved} />);
    fireEvent.pointerMove(map(), { pointerId: 1, clientX: 170, clientY: 90 });
    fireEvent.pointerMove(map(), { pointerId: 1, clientX: 150, clientY: 90 });
    await waitFor(() => expect(onCenter).toHaveBeenCalledTimes(2));
    const again = onCenter.mock.calls[1]![0];
    expect(again.x).toBeCloseTo(target.x);
    expect(again.y).toBeCloseTo(target.y);
    expect(viewBox().getAttribute('width')).not.toBe(boxAtDown);
    const frozenWidth = viewBox().getAttribute('width');

    // After the drag the map fits the content and the view again.
    fireEvent.pointerUp(map(), { pointerId: 1, clientX: 150, clientY: 90 });
    expect(viewBox().getAttribute('width')).not.toBe(frozenWidth);
    fireEvent.pointerMove(map(), { pointerId: 1, clientX: 10, clientY: 10 });
    expect(onCenter).toHaveBeenCalledTimes(2);
  });
});

describe('IdeaBoardMinimap teammates', () => {
  it("draws only the teammates' views on this page", () => {
    const peer = (id: string, page?: string) => ({
      id,
      name: id,
      color: '#e5484d',
      selection: [],
      drags: {},
      lastSeen: 1,
      viewport: { x: 9000, y: 9000, zoom: 1, w: 400, h: 300, ...(page ? { page } : {}) },
    });
    const presence = {
      peers: [peer('ada'), peer('bo', 'p2')],
      pings: [],
      followId: null,
      setFollowId: vi.fn(),
      broadcastPing: vi.fn(),
      reactions: [],
      summonedBy: null,
    } as unknown as CanvasPresenceApi;
    render(
      <CanvasPresenceContext.Provider value={presence}>
        <IdeaBoardMinimap
          notes={NOTES}
          sections={[]}
          view={{ x: 0, y: 0, width: 400, height: 300 }}
          page="p2"
          open
          onToggle={vi.fn()}
          onCenter={vi.fn()}
        />
      </CanvasPresenceContext.Provider>,
    );
    const drawn = [...document.querySelectorAll('.idea-minimap__peer')];
    expect(drawn).toHaveLength(1);
  });
});
