// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { OrbitComment } from '@/platform';
import { OrbitComments } from './OrbitComments';
import { OrbitComposer } from './OrbitComposer';

/** A request the test settles by hand, with the host's busy flag around it. */
function useHeldRequest() {
  const [busy, setBusy] = useState(false);
  const [settle, setSettle] = useState<((ok: boolean) => void) | null>(null);
  const send = () => {
    setBusy(true);
    return new Promise<boolean>((resolve) => {
      setSettle(() => (ok: boolean) => {
        setBusy(false);
        resolve(ok);
      });
    });
  };
  return { busy, send, settle };
}

let settleRequest: ((ok: boolean) => void) | null = null;

function ComposerHost() {
  const request = useHeldRequest();
  settleRequest = request.settle;
  return <OrbitComposer avatarSeed="" busy={request.busy} onPost={request.send} />;
}

const mine: OrbitComment = {
  id: 'c-ada',
  entityType: 'item',
  entityId: 'two-sum-sorted',
  author: null,
  reaction: null,
  body: 'Check first.',
  createdAt: '2026-09-14T12:05:00Z',
  editedAt: null,
  mine: true,
};

function CommentsHost() {
  const request = useHeldRequest();
  settleRequest = request.settle;
  return (
    <OrbitComments
      comments={[mine]}
      count={1}
      canModerate={false}
      showVotes={false}
      busy={request.busy}
      hasMore={false}
      highlightId={null}
      signedIn
      onEdit={request.send}
      onDelete={async () => true}
      onLoadMore={() => undefined}
    />
  );
}

const commandEnter = (target: Element) =>
  fireEvent.keyDown(target, { key: 'Enter', metaKey: true });

describe('Orbit composer focus', () => {
  it('keeps the keyboard in the box while a ⌘Enter post is sending', async () => {
    render(<ComposerHost />);
    const box = screen.getByRole('textbox', { name: 'Add a comment' }) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Sort, then sweep.' } });
    box.focus();
    commandEnter(box);

    // `disabled` would drop the focus to <body> for the whole request.
    expect(box.disabled).toBe(false);
    expect(box.readOnly).toBe(true);
    expect(box.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(box);

    await act(async () => settleRequest?.(true));
    expect(box.value).toBe('');
    expect(box.readOnly).toBe(false);
    expect(document.activeElement).toBe(box);
  });

  it('keeps focus on Post while it sends and stays off for an empty draft', async () => {
    render(<ComposerHost />);
    const box = screen.getByRole('textbox', { name: 'Add a comment' });
    const post = screen.getByRole('button', { name: 'Post' });
    expect(post.getAttribute('aria-disabled')).toBe('true');
    fireEvent.change(box, { target: { value: 'Sort, then sweep.' } });
    expect(post.hasAttribute('aria-disabled')).toBe(false);
    post.focus();
    fireEvent.click(post);

    const posting = screen.getByRole('button', { name: 'Posting…' });
    expect(posting).toBe(post);
    expect(post.hasAttribute('disabled')).toBe(false);
    expect(post.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(post);
    await act(async () => settleRequest?.(true));
    expect(document.activeElement).toBe(post);
  });
});

describe('Orbit comment edit focus', () => {
  it('keeps the keyboard in the edit box while saving, then hands it to Edit', async () => {
    render(<CommentsHost />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const box = screen.getByRole('textbox', { name: 'Edit' }) as HTMLTextAreaElement;
    expect(document.activeElement).toBe(box);
    fireEvent.change(box, { target: { value: 'Check first, then insert.' } });
    commandEnter(box);

    expect(box.disabled).toBe(false);
    expect(box.readOnly).toBe(true);
    expect(box.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(box);

    await act(async () => settleRequest?.(true));
    expect(screen.queryByRole('textbox', { name: 'Edit' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit' }));
  });

  it('gives the focus back to Edit when Escape cancels the edit', () => {
    render(<CommentsHost />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Edit' }), { key: 'Escape' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit' }));
  });
});
