/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installPublicPageScroll } from './publicPageScroll';
import { pushAppUrl } from './appRoute';

let root: HTMLElement;
let dispose: (() => void) | undefined;

function page(height = 2000) {
  const scroller = document.createElement('section');
  scroller.style.overflowY = 'auto';
  Object.defineProperties(scroller, {
    clientHeight: { value: 500 },
    scrollHeight: { value: height, configurable: true },
  });
  scroller.scrollTo = vi.fn((options?: ScrollToOptions | number, y?: number) => {
    scroller.scrollTop = Math.min(
      (typeof options === 'number' ? y : options?.top) ?? 0,
      scroller.scrollHeight - scroller.clientHeight,
    );
  });
  root.replaceChildren(scroller);
  return scroller;
}

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  window.history.replaceState({ existingMarker: 'preserved' }, '', '/home');
  root = document.createElement('main');
  document.body.append(root);
});

afterEach(() => {
  dispose?.();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('public page scrolling', () => {
  it('restores a history entry after its page remounts and preserves unrelated history markers', async () => {
    const landing = page();
    dispose = installPublicPageScroll(root, () => true);
    landing.scrollTop = 750;
    const landingEntry = window.history.state;
    expect(landingEntry.existingMarker).toBe('preserved');
    pushAppUrl('/about');
    page();
    await vi.advanceTimersByTimeAsync(100);

    window.history.replaceState(landingEntry, '', '/home');
    window.dispatchEvent(new PopStateEvent('popstate'));
    const returnedLanding = page();
    await vi.advanceTimersByTimeAsync(100);

    expect(returnedLanding.scrollTop).toBe(750);
  });

  it('does not overwrite page position when an inner panel scrolls', () => {
    const landing = page();
    dispose = installPublicPageScroll(root, () => true);
    landing.scrollTop = 600;
    landing.dispatchEvent(new Event('scroll'));
    const panel = document.createElement('div');
    panel.style.overflowY = 'auto';
    landing.append(panel);
    panel.scrollTop = 30;
    panel.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('pagehide'));

    expect(window.history.state.linearPublicPageScroll.top).toBe(600);
  });

  it('restores a saved section entry when the router commits before the navigation listener', async () => {
    const landing = page();
    root.dataset.route = 'home';
    dispose = installPublicPageScroll(root, () => true);
    landing.scrollTop = 600;
    landing.dispatchEvent(new Event('scroll'));
    const landingEntry = window.history.state;
    pushAppUrl('/about#mission');
    const about = page();
    root.dataset.route = 'about';
    about.scrollTop = 750;
    about.dispatchEvent(new Event('scroll'));
    const aboutEntry = window.history.state;

    window.history.replaceState(landingEntry, '', '/home');
    window.dispatchEvent(new PopStateEvent('popstate'));
    page();
    root.dataset.route = 'home';
    await vi.advanceTimersByTimeAsync(100);

    window.history.replaceState(aboutEntry, '', '/about#mission');
    const returnedAbout = page();
    root.dataset.route = 'about';
    returnedAbout.scrollTop = 1400;
    window.dispatchEvent(new PopStateEvent('popstate'));
    await vi.advanceTimersByTimeAsync(100);

    expect(returnedAbout.scrollTop).toBe(750);
  });

  it('keeps continuous scrolling from repeatedly rewriting browser history', () => {
    const landing = page();
    dispose = installPublicPageScroll(root, () => true);
    const replace = vi.spyOn(window.history, 'replaceState');
    for (let top = 0; top < 1000; top += 10) {
      landing.scrollTop = top;
      landing.dispatchEvent(new Event('scroll'));
    }
    expect(replace).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('pagehide'));
    expect(replace).toHaveBeenCalledTimes(1);
    expect(window.history.state.linearPublicPageScroll.top).toBe(990);
  });

  it('restores after a document traversal snapshots history before pagehide', async () => {
    window.history.replaceState(null, '', '/about#mission');
    const about = page();
    dispose = installPublicPageScroll(root, () => true);
    about.scrollTop = 750;
    about.dispatchEvent(new Event('scroll'));
    const traversedEntry = window.history.state;
    window.dispatchEvent(new Event('pagehide'));
    dispose();

    vi.resetModules();
    const { installPublicPageScroll: installFreshDocument } = await import('./publicPageScroll');
    window.history.replaceState(traversedEntry, '', '/about#mission');
    const returnedAbout = page();
    returnedAbout.scrollTop = 1400;
    dispose = installFreshDocument(root, () => true);
    await vi.advanceTimersByTimeAsync(100);

    expect(returnedAbout.scrollTop).toBe(750);
  });

  it('does not overwrite the destination history state during an outgoing pagehide', () => {
    const landing = page();
    dispose = installPublicPageScroll(root, () => true);
    landing.scrollTop = 600;
    landing.dispatchEvent(new Event('scroll'));
    const landingEntry = window.history.state;
    pushAppUrl('/about#mission');
    const about = page();
    about.scrollTop = 750;
    about.dispatchEvent(new Event('scroll'));
    const aboutKey = window.history.state.linearPublicPageScrollKey;

    window.history.replaceState(landingEntry, '', '/about#mission');
    window.dispatchEvent(new Event('pagehide'));

    expect(window.history.state).toEqual(landingEntry);
    const persisted = new Map(
      JSON.parse(sessionStorage.getItem('linearPublicPageScrollPositions')!),
    );
    expect(persisted.get(aboutKey)).toEqual({ href: '/about#mission', top: 750, left: 0 });
  });

  it.each(['/about#mission', '/learn'])(
    'restores an earlier SPA entry after %s unloads the document',
    async (nextRoute) => {
      const landing = page();
      const isPublic = () => location.pathname !== '/learn';
      dispose = installPublicPageScroll(root, isPublic);
      landing.scrollTop = 600;
      landing.dispatchEvent(new Event('scroll'));
      const landingEntry = window.history.state;
      pushAppUrl(nextRoute);
      const nextPage = page();
      nextPage.scrollTop = 750;
      nextPage.dispatchEvent(new Event('scroll'));
      window.dispatchEvent(new Event('pagehide'));
      dispose();

      vi.resetModules();
      const { installPublicPageScroll: installFreshDocument } = await import('./publicPageScroll');
      window.history.replaceState(landingEntry, '', '/home');
      const returnedLanding = page();
      dispose = installFreshDocument(root, isPublic);
      await vi.advanceTimersByTimeAsync(100);

      expect(returnedLanding.scrollTop).toBe(600);
    },
  );

  it('leaves application pages and fresh section anchors to their own scrolling behavior', async () => {
    const landing = page();
    dispose = installPublicPageScroll(root, () => !location.pathname.startsWith('/learn'));
    pushAppUrl('/about#contact');
    const about = page();
    about.scrollTop = 400;
    await vi.advanceTimersByTimeAsync(100);
    expect(about.scrollTo).not.toHaveBeenCalled();

    pushAppUrl('/learn/studio?item=two-sum#view');
    const studio = page();
    studio.scrollTop = 100;
    studio.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(100);
    expect(window.history.state?.linearPublicPageScroll).toBeUndefined();
    expect(studio.scrollTo).not.toHaveBeenCalled();
    expect(landing.scrollTo).not.toHaveBeenCalled();
  });

  it('waits for slow lazy content beyond five seconds before restoring a lower position', async () => {
    window.history.replaceState(
      { linearPublicPageScroll: { href: '/home', top: 900, left: 0 } },
      '',
      '/home',
    );
    const landing = page(600);
    dispose = installPublicPageScroll(root, () => true);
    await vi.advanceTimersByTimeAsync(5500);
    expect(landing.scrollTop).toBe(100);

    Object.defineProperty(landing, 'scrollHeight', { value: 2000 });
    landing.append(document.createElement('article'));
    await vi.advanceTimersByTimeAsync(100);
    expect(landing.scrollTop).toBe(900);
  });

  it('restores after native fragment navigation finishes showing a loaded document', async () => {
    window.history.replaceState(
      { linearPublicPageScroll: { href: '/home#journey', top: 900, left: 0 } },
      '',
      '/home#journey',
    );
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
    const landing = page();
    dispose = installPublicPageScroll(root, () => true);
    await vi.advanceTimersByTimeAsync(100);
    expect(landing.scrollTo).not.toHaveBeenCalled();

    readyState.mockReturnValue('complete');
    window.dispatchEvent(new Event('pageshow'));
    landing.scrollTop = 1400;
    await vi.advanceTimersByTimeAsync(100);

    expect(landing.scrollTop).toBe(900);
  });
});
