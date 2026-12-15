/** Pure key → transport action map for focused playback chrome. */

export type TransportKeyAction = 'none' | 'prev' | 'next' | 'toggle-play' | 'first' | 'last';

export const TRANSPORT_KEYBOARD_HINT = '←/→ step · Space play/pause · Home/End jump to start/end';

/**
 * Resolve a keydown to a transport action. Skip when the target is editable
 * (caller checks) or when Space would activate a focused button (avoid double-toggle).
 */
export function resolveTransportKeyAction(
  key: string,
  opts?: { spaceOnActivator?: boolean },
): TransportKeyAction {
  if (key === ' ' && opts?.spaceOnActivator) return 'none';
  switch (key) {
    case 'ArrowLeft':
      return 'prev';
    case 'ArrowRight':
      return 'next';
    case ' ':
      return 'toggle-play';
    case 'Home':
      return 'first';
    case 'End':
      return 'last';
    default:
      return 'none';
  }
}

export function isTransportSpaceActivator(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'button' || tag === 'a') return true;
  return target.closest('button, a, [role="button"]') != null;
}
