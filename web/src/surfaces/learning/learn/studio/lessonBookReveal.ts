/** Scroll a book leaf (or an anchor inside one) into view within the content scroller. */
export function revealLessonBookPage(target: HTMLElement): void {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const behavior = reduceMotion ? 'auto' : 'smooth';
  const contentScroll = target.closest<HTMLElement>('[data-book-scroll="content"]');

  target.scrollTo?.({ top: 0, behavior });
  if (contentScroll && contentScroll.scrollHeight > contentScroll.clientHeight + 1) {
    const targetTop =
      target.getBoundingClientRect().top -
      contentScroll.getBoundingClientRect().top +
      contentScroll.scrollTop;
    contentScroll.scrollTo?.({ top: Math.max(0, targetTop), behavior });
    return;
  }

  target.scrollIntoView?.({ behavior, block: 'nearest', inline: 'nearest' });
}
