import { readReducedMotion } from '@/lib/utils/useReducedMotion';

export function scrollPageToTop(from: HTMLElement): void {
  const behavior: ScrollBehavior = readReducedMotion() ? 'instant' : 'smooth';
  let parent = from.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) {
      parent.scrollTo({ top: 0, behavior });
      return;
    }
    parent = parent.parentElement;
  }
  window.scrollTo({ top: 0, behavior });
}
