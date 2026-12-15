// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildMinimalProjectState, getProjectShareUrl } from '@/store/project-state';
import { ShareUrlPopover } from './ShareUrlPopover';

const share = { item: 'two-sum', mode: 'learn' as const };

describe('ShareUrlPopover', () => {
  it('reads the canvas state when opened, not when rendered', () => {
    let state = buildMinimalProjectState(share, 'learn', [], []);
    const getState = vi.fn(() => state);
    render(<ShareUrlPopover getState={getState} />);
    expect(getState).not.toHaveBeenCalled();

    state = buildMinimalProjectState({ ...share, item: 'three-sum' }, 'learn', [], []);
    fireEvent.click(screen.getByRole('button', { name: 'Share canvas URL' }));

    expect(getState).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Share URL')).toHaveProperty('value', getProjectShareUrl(state));
  });

  // A snapshot link is a copy: it must not join its recipient to the sharer's room.
  it('leaves the live room out of the link', () => {
    const before = window.location.href;
    window.history.replaceState(
      null,
      '',
      '/learn/studio?item=two-sum&room=ROOM1234&sessionKind=collab&tool=poker#guestToken=tok&x=1',
    );
    try {
      const state = buildMinimalProjectState(share, 'learn', [], []);
      render(<ShareUrlPopover getState={() => state} />);
      fireEvent.click(screen.getByRole('button', { name: 'Share canvas URL' }));
      const url = new URL(String((screen.getByLabelText('Share URL') as HTMLInputElement).value));
      expect(url.searchParams.get('item')).toBe('two-sum');
      expect(url.searchParams.get('state')).toBeTruthy();
      for (const key of ['room', 'sessionKind', 'tool'])
        expect(url.searchParams.has(key)).toBe(false);
      expect(url.hash).toBe('#x=1');
    } finally {
      window.history.replaceState(null, '', before);
    }
  });
});
