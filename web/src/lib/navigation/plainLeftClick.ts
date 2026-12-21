import type { MouseEvent } from 'react';

/** A click the app handles itself; modified and middle clicks stay with the browser. */
export function isPlainLeftClick(event: MouseEvent<HTMLElement>): boolean {
  return !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0;
}
