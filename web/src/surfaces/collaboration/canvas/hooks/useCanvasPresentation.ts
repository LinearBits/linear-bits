import { useEffect, useRef, type RefObject } from 'react';
import { fullscreenAvailable } from '@linearbits/shared/browser/fullscreen';
import { useToast } from '@/shell/ToastProvider';
import { useWorkspaceChrome, useWorkspaceNavigation } from '@/store/workspace';

/**
 * Sync presentation mode with the browser Fullscreen API on the canvas host.
 * Falls back gracefully when fullscreen is unavailable (e.g. iOS Safari).
 */
export function useCanvasPresentation(hostRef: RefObject<HTMLElement | null>) {
  const { present, setPresent } = useWorkspaceChrome();
  const { mode } = useWorkspaceNavigation();
  const { push: pushToast } = useToast();
  const wasPresentRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || mode !== 'visualize') return;

    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    // Not just "does the method exist": an embedded document forbids fullscreen
    // outright, and asking anyway prints a permissions-policy violation before
    // it rejects.
    const enter = fullscreenAvailable(host) ? host.requestFullscreen?.bind(host) : undefined;
    const exit = document.exitFullscreen?.bind(document);

    if (present && !wasPresentRef.current) {
      wasPresentRef.current = true;
      if (!enter) {
        wasPresentRef.current = false;
        setPresent(false);
        pushToast("Fullscreen isn't available here.", 'bad');
        return;
      }
      void enter().catch(() => {
        wasPresentRef.current = false;
        setPresent(false);
        pushToast("Couldn't enter fullscreen.", 'bad');
      });
    } else if (!present && wasPresentRef.current) {
      wasPresentRef.current = false;
      if (doc.fullscreenElement === host || doc.webkitFullscreenElement === host) {
        void exit?.().catch(() => {
          pushToast("Couldn't exit fullscreen.", 'bad');
        });
      }
    }
  }, [present, mode, hostRef, pushToast, setPresent]);

  useEffect(() => {
    const onChange = () => {
      const host = hostRef.current;
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const fs = doc.fullscreenElement ?? doc.webkitFullscreenElement;
      if (!fs && present && host) setPresent(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, [present, setPresent, hostRef]);
}
