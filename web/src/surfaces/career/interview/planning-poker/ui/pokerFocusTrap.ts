/**
 * The focus trap of the poker sheets (the backlog drawer, the shortcuts sheet,
 * the session dialog). Tab moves on by itself inside the sheet; at either edge
 * it wraps (`tabWrapTarget`) — also from focus resting on something Tab never
 * lands on, a `tabindex="-1"` element or the sheet itself, from where it used
 * to walk out to the page behind.
 */
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';

export function trapSheetTab(
  event: ReactKeyboardEvent<HTMLElement>,
  root: HTMLElement | null,
): void {
  if (event.key !== 'Tab' || !root) return;
  const stops = listFocusables(root);
  if (!stops.length) return;
  const active = root.ownerDocument.activeElement;
  const target = root.contains(active)
    ? tabWrapTarget(stops, active, event.shiftKey)
    : event.shiftKey
      ? stops[stops.length - 1]!
      : stops[0]!;
  if (!target) return;
  event.preventDefault();
  target.focus();
}
