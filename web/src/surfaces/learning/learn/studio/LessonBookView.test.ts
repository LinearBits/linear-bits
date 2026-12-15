// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { revealLessonBookPage } from './LessonBookView';

function setDimension(
  element: HTMLElement,
  property: 'clientHeight' | 'scrollHeight',
  value: number,
) {
  Object.defineProperty(element, property, { configurable: true, value });
}

describe('revealLessonBookPage', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it('aligns either stacked mobile leaf to the top of the shared scroll container', () => {
    const contentScroll = document.createElement('div');
    contentScroll.dataset.bookScroll = 'content';
    const left = document.createElement('section');
    const right = document.createElement('section');
    contentScroll.append(left, right);
    document.body.append(contentScroll);

    setDimension(contentScroll, 'clientHeight', 600);
    setDimension(contentScroll, 'scrollHeight', 1800);
    Object.defineProperty(contentScroll, 'scrollTop', { configurable: true, value: 1267 });
    vi.spyOn(contentScroll, 'getBoundingClientRect').mockReturnValue({
      top: 100,
    } as DOMRect);
    vi.spyOn(left, 'getBoundingClientRect').mockReturnValue({ top: -1167 } as DOMRect);
    vi.spyOn(right, 'getBoundingClientRect').mockReturnValue({ top: 433 } as DOMRect);
    const sharedScrollTo = vi.fn();
    const leftScrollTo = vi.fn();
    const rightScrollTo = vi.fn();
    Object.defineProperty(contentScroll, 'scrollTo', { configurable: true, value: sharedScrollTo });
    Object.defineProperty(left, 'scrollTo', { configurable: true, value: leftScrollTo });
    Object.defineProperty(right, 'scrollTo', { configurable: true, value: rightScrollTo });

    revealLessonBookPage(right);
    expect(sharedScrollTo).toHaveBeenLastCalledWith({ top: 1600, behavior: 'smooth' });

    revealLessonBookPage(left);
    expect(sharedScrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });
    expect(leftScrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(rightScrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });

  it('keeps desktop navigation scoped to the independently scrolling leaf', () => {
    const contentScroll = document.createElement('div');
    contentScroll.dataset.bookScroll = 'content';
    const page = document.createElement('section');
    contentScroll.append(page);
    document.body.append(contentScroll);

    setDimension(contentScroll, 'clientHeight', 600);
    setDimension(contentScroll, 'scrollHeight', 600);
    const sharedScrollTo = vi.fn();
    const pageScrollTo = vi.fn();
    const pageScrollIntoView = vi.fn();
    Object.defineProperty(contentScroll, 'scrollTo', { configurable: true, value: sharedScrollTo });
    Object.defineProperty(page, 'scrollTo', { configurable: true, value: pageScrollTo });
    Object.defineProperty(page, 'scrollIntoView', {
      configurable: true,
      value: pageScrollIntoView,
    });

    revealLessonBookPage(page);

    expect(pageScrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(sharedScrollTo).not.toHaveBeenCalled();
    expect(pageScrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    });
  });
});
