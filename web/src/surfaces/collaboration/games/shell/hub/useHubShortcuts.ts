/**
 * Desktop keyboard shortcuts for the hub. Bound via `event.code` so they work
 * on any keyboard layout (KeyR is KeyR on Arabic layouts too), and never fire
 * while typing in an input/textarea/contenteditable or inside or behind a modal.
 */
import { useEffect, useRef } from 'react';
import { isBehindModal } from '@linearbits/sdk/ui';

export interface HubShortcutHandlers {
  focusSearch: () => void;
  toggleReady: (() => void) | null;
  surprise: (() => void) | null;
  toggleInvite: () => void;
  recenter?: (() => void) | undefined;
  stageNth: (index: number) => void;
  showHelp: () => void;
  closeOverlays: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function useHubShortcuts(enabled: boolean, handlers: HubShortcutHandlers): void {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const h = ref.current;
      if (e.key === 'Escape') {
        h.closeOverlays();
        return;
      }
      if (isEditableTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isBehindModal()) return;

      // `?` needs the produced key (Shift+Slash on most layouts) — check first.
      if (e.key === '?') {
        e.preventDefault();
        h.showHelp();
        return;
      }

      switch (e.code) {
        case 'Slash':
          e.preventDefault();
          h.focusSearch();
          return;
        case 'KeyR':
          if (h.toggleReady) {
            e.preventDefault();
            h.toggleReady();
          }
          return;
        case 'KeyS':
          if (h.surprise) {
            e.preventDefault();
            h.surprise();
          }
          return;
        case 'KeyI':
          e.preventDefault();
          h.toggleInvite();
          return;
        case 'KeyM':
          if (h.recenter) {
            e.preventDefault();
            h.recenter();
          }
          return;
        default:
          break;
      }

      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5));
        if (n >= 1 && n <= 9) {
          e.preventDefault();
          h.stageNth(n - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
