/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scrollPageToTop } from './pageScroll';

vi.mock('@/lib/utils/useReducedMotion', () => ({ readReducedMotion: () => true }));

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('scrollPageToTop', () => {
  it('returns the enclosing page to its top without moving the app shell', () => {
    document.body.innerHTML =
      '<main style="overflow: hidden"><div style="overflow-y: auto"><footer><button>Top</button></footer></div></main>';
    const scroller = document.querySelector('main > div') as HTMLElement;
    const scrollTo = vi.spyOn(scroller, 'scrollTo');
    const windowScroll = vi.spyOn(window, 'scrollTo');

    scrollPageToTop(document.querySelector('button')!);

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
    expect(windowScroll).not.toHaveBeenCalled();
  });

  it('uses document scrolling when the footer has no enclosing scroll pane', () => {
    document.body.innerHTML = '<footer><button>Top</button></footer>';
    const windowScroll = vi.spyOn(window, 'scrollTo');

    scrollPageToTop(document.querySelector('button')!);

    expect(windowScroll).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
  });
});
