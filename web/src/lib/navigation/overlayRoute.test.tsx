/**
 * @vitest-environment happy-dom
 */
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentAppHref, pushAppUrl, replaceAppUrl } from './appRoute';
import {
  closeOverlay,
  hrefWithGlobalOverlays,
  hrefWithoutOverlays,
  openOverlay,
  readOverlayParam,
  searchWithOverlay,
  searchWithParams,
  updateOverlay,
  useOverlayClaim,
  useOverlayParam,
} from './overlayRoute';

function Owner({ id, follow, label }: { id: string; follow?: boolean; label: string }) {
  const shown = useOverlayClaim('memroom', id, { follow: follow === true });
  return shown ? <div data-testid="shown">{label}</div> : null;
}

describe('overlayRoute', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn/studio?item=two-sum#notes');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('edits only overlay keys and keeps every other param byte for byte', () => {
    expect(searchWithOverlay('?item=a%20b&theme=dark', { anim: 'two-sum' })).toBe(
      '?item=a%20b&theme=dark&anim=two-sum',
    );
    expect(searchWithOverlay('?anim=x&item=a', { anim: 'y', animv: null })).toBe('?anim=y&item=a');
    expect(searchWithOverlay('?anim=x', { anim: null })).toBe('');
    expect(searchWithOverlay('', { quiz: 'decoder:3' })).toBe('?quiz=decoder:3');
    expect(hrefWithoutOverlays('/learn/studio?item=a&anim=a&animv=v#p/1')).toBe(
      '/learn/studio?item=a#p/1',
    );
  });

  it('carries the chrome overlays open now onto another page, never a page overlay', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?item=two-sum&anim=two-sum&scratch=pad-1&game=chess&level=3',
    );
    expect(hrefWithGlobalOverlays('/learn/plans#plan/p1')).toBe(
      '/learn/plans?scratch=pad-1&game=chess&level=3#plan/p1',
    );
    // A target that names its own game keeps it, level included.
    expect(hrefWithGlobalOverlays('/learn/dojo?game=vim')).toBe(
      '/learn/dojo?game=vim&scratch=pad-1',
    );
    // A company loop `?level=mid` without an open game overlay never leaks onto another route.
    window.history.replaceState(null, '', '/learn/plans?company=google&level=mid');
    expect(hrefWithGlobalOverlays('/learn/tech/python')).toBe('/learn/tech/python');
  });

  it('opens with a pushed entry and closes back onto the page it opened over', async () => {
    const push = vi.spyOn(window.history, 'pushState');
    const back = vi.spyOn(window.history, 'back');
    vi.useFakeTimers();

    openOverlay('anim', 'two-sum');
    expect(push).toHaveBeenCalledTimes(1);
    expect(currentAppHref()).toBe('/learn/studio?item=two-sum&anim=two-sum#notes');
    expect(readOverlayParam('anim')).toBe('two-sum');

    updateOverlay({ animv: 'brute' });
    expect(push).toHaveBeenCalledTimes(1);
    expect(currentAppHref()).toBe('/learn/studio?item=two-sum&anim=two-sum&animv=brute#notes');

    closeOverlay('anim');
    // Closed at once — the dialog does not wait for the traversal.
    expect(currentAppHref()).toBe('/learn/studio?item=two-sum#notes');
    expect(back).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('hides the duplicate-entry pop from page popstate listeners', async () => {
    const traversed = vi.fn();
    const pageListener = vi.fn();
    window.addEventListener('popstate', traversed, true);
    window.addEventListener('popstate', pageListener);
    openOverlay('anim', 'two-sum');
    closeOverlay('anim');
    await vi.waitFor(() => expect(traversed).toHaveBeenCalledTimes(1), { timeout: 1000 });
    window.removeEventListener('popstate', traversed, true);
    window.removeEventListener('popstate', pageListener);

    expect(pageListener).not.toHaveBeenCalled();
    expect(currentAppHref()).toBe('/learn/studio?item=two-sum#notes');
  });

  it('keeps a navigation that follows a close instead of backing it away', () => {
    const back = vi.spyOn(window.history, 'back');
    vi.useFakeTimers();

    openOverlay('anim', 'two-sum');
    closeOverlay('anim');
    pushAppUrl('/learn/studio?item=two-sum&mode=visualize');
    vi.runAllTimers();

    expect(back).not.toHaveBeenCalled();
    expect(currentAppHref()).toBe('/learn/studio?item=two-sum&mode=visualize');
  });

  it('takes a room’s Spatial quiz down with the room', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?item=two-sum&memroom=two-sum&quiz=spatial',
    );
    closeOverlay('memroom');
    expect(currentAppHref()).toBe('/learn/studio?item=two-sum');
  });

  it('lets a jump out of an overlay take the entry the overlay pushed', () => {
    const back = vi.spyOn(window.history, 'back');
    vi.useFakeTimers();
    const depth = window.history.length;

    openOverlay('house', 'map');
    const replace = closeOverlay('house');
    expect(replace).toBe(true);
    replaceAppUrl('/learn/studio?item=three-sum#notes');
    vi.runAllTimers();

    expect(back).not.toHaveBeenCalled();
    expect(window.history.length).toBe(depth + 1);
    expect(currentAppHref()).toBe('/learn/studio?item=three-sum#notes');
  });

  it('closes a deep-linked overlay in place (nothing of ours to go back to)', () => {
    const back = vi.spyOn(window.history, 'back');
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/learn/studio?item=two-sum&memroom=two-sum&plate=p2');

    expect(closeOverlay('memroom')).toBe(false);
    vi.runAllTimers();

    expect(back).not.toHaveBeenCalled();
    expect(currentAppHref()).toBe('/learn/studio?item=two-sum');
  });

  it('swaps an already-open overlay in place', () => {
    const push = vi.spyOn(window.history, 'pushState');
    openOverlay('settings', 'account');
    openOverlay('settings', 'billing');
    expect(push).toHaveBeenCalledTimes(1);
    expect(readOverlayParam('settings')).toBe('billing');
  });

  it('keeps unrelated history.state on in-place rewrites', () => {
    window.history.replaceState({ chunkRetry: 1 }, '', '/learn/studio?item=two-sum');
    replaceAppUrl('/learn/studio?item=two-sum&theme=dark');
    expect(window.history.state).toEqual({ chunkRetry: 1 });
  });

  it('re-renders param readers on app URL writes', () => {
    const { result } = renderHook(() => useOverlayParam('scratch'));
    expect(result.current).toBeNull();
    act(() => openOverlay('scratch', 'new'));
    expect(result.current).toBe('new');
  });

  it('opens one owner per URL — the most recently mounted', () => {
    window.history.replaceState(null, '', '/learn/studio?item=a&memroom=a');
    const view = render(
      <>
        <Owner id="a" label="masthead" />
        <Owner id="a" label="inner" />
      </>,
    );
    expect(view.getAllByTestId('shown').map((node) => node.textContent)).toEqual(['inner']);
    view.unmount();
  });

  it('moves the URL with a following owner when its id pages', () => {
    window.history.replaceState(null, '', '/learn/studio?item=a&memroom=a&plate=p2');
    const view = render(<Owner id="a" follow label="room" />);
    expect(view.queryByTestId('shown')).not.toBeNull();

    view.rerender(<Owner id="b" follow label="room" />);

    expect(view.queryByTestId('shown')).not.toBeNull();
    expect(currentAppHref()).toBe('/learn/studio?item=a&memroom=b');
    view.unmount();
  });

  it('does not follow when the owner was not showing the overlay', () => {
    window.history.replaceState(null, '', '/learn/studio?item=a&memroom=z');
    const view = render(<Owner id="a" follow label="room" />);
    view.rerender(<Owner id="b" follow label="room" />);
    expect(view.queryByTestId('shown')).toBeNull();
    expect(readOverlayParam('memroom')).toBe('z');
    view.unmount();
  });

  it('URL-encodes special characters in searchWithParams parameter names', () => {
    expect(searchWithParams('?item=two-sum', { 'a&b=c': '1' })).toBe('?item=two-sum&a%26b%3Dc=1');
    expect(searchWithParams('?item=two-sum&a%26b%3Dc=1', { 'a&b=c': null })).toBe('?item=two-sum');
  });

  it('pops stacked companion overlays together when closing the parent overlay and strips stale markers on fallback close', () => {
    const go = vi.spyOn(window.history, 'go');
    vi.useFakeTimers();

    openOverlay('memroom', 'two-sum');
    openOverlay('quiz', 'spatial');
    expect(currentAppHref()).toBe('/learn/studio?item=two-sum&memroom=two-sum&quiz=spatial#notes');

    expect(closeOverlay('memroom')).toBe(true);
    expect(currentAppHref()).toBe('/learn/studio?item=two-sum#notes');
    expect(window.history.state).toBeNull();
    vi.runAllTimers();
    expect(go).toHaveBeenCalledWith(-2);

    // Fallback close when the base URL moved underneath strips any leftover linearOverlay marker.
    window.history.replaceState(
      { linearOverlay: { key: 'anim', base: '/other' }, keep: 1 },
      '',
      '/learn/studio?item=two-sum&anim=two-sum',
    );
    expect(closeOverlay('anim')).toBe(false);
    expect(window.history.state).toEqual({ keep: 1 });
  });
});
