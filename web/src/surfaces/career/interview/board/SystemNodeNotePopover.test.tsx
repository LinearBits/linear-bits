/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { SystemNodeComment } from '@/lib/session/systemDesignElement';
import {
  CanvasCollabContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { createSystemElement, MAX_COMMENTS_PER_NODE } from './ideaSystemPrimitives';
import { SystemNodeNotePopover } from './SystemNodeNotePopover';

afterEach(cleanup);

function comment(id: string, authorName: string, extra: Partial<SystemNodeComment> = {}) {
  return { id, authorName, text: `note ${id}`, createdAt: 1, ...extra };
}

function popover(
  comments: SystemNodeComment[],
  collab: Partial<CanvasCollabApi> | null = null,
  onUpdate = vi.fn(),
) {
  const element = { ...createSystemElement('database', 100, 100, 'Orders DB'), comments };
  render(
    <CanvasCollabContext.Provider value={collab as CanvasCollabApi | null}>
      <SystemNodeNotePopover
        element={element}
        anchorLeft={0}
        anchorTop={0}
        author={{ name: 'Guest' }}
        onUpdate={onUpdate}
        onClose={() => {}}
      />
    </CanvasCollabContext.Provider>,
  );
  return onUpdate;
}

describe('SystemNodeNotePopover', () => {
  it('lets a room guest delete only their own node comments', () => {
    popover([comment('mine', 'Guest'), comment('theirs', 'Interviewer')], {
      isCollaborating: true,
      isHost: false,
    });
    expect(
      screen.getByTestId('sys-node-comment-mine').querySelector('[aria-label="Delete comment"]'),
    ).not.toBeNull();
    expect(
      screen.getByTestId('sys-node-comment-theirs').querySelector('[aria-label="Delete comment"]'),
    ).toBeNull();
  });

  it('lets the host moderate every comment', () => {
    popover([comment('theirs', 'Candidate')], { isCollaborating: true, isHost: true });
    expect(screen.getByRole('button', { name: 'Delete comment' })).toBeDefined();
  });

  it('closes the reply form at the comment cap instead of dropping the new comment', () => {
    const full = Array.from({ length: MAX_COMMENTS_PER_NODE }, (_, i) => comment(`c${i}`, 'Guest'));
    popover(full);
    expect(screen.queryByTestId('sys-node-comment-input')).toBeNull();
    expect(screen.getByTestId('sys-node-thread-full')).toBeDefined();
  });

  it('renders only plain colors from a peer-written author color', () => {
    popover([
      comment('tracker', 'Peer', { authorColor: 'url(https://tracker.example/x.png)' }),
      comment('plain', 'Peer', { authorColor: '#10b981' }),
    ]);
    const avatar = (id: string) =>
      screen
        .getByTestId(`sys-node-comment-${id}`)
        .querySelector<HTMLElement>('.idea-sketch__node-comment-avatar')!;
    expect(avatar('tracker').style.background).not.toContain('url');
    expect(avatar('plain').style.background).toBe('#10b981');
  });
});
