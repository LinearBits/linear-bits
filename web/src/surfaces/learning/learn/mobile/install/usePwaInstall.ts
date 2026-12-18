import { useEffect, useState } from 'react';
import { readStorageText, writeStorageText } from '@/store/persistence';
import { STORAGE_KEYS } from '@/store/storageKeys';

// The event type is not in lib.dom.d.ts for all TS versions.
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_EVENT = 'linear-learn:pwa-install-dismissed';

function readDismissed(): boolean {
  return readStorageText(STORAGE_KEYS.INSTALL_PROMPT_DISMISSED) === '1';
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  // navigator.standalone is Safari/iOS-specific; matchMedia covers Chrome/Android.
  if ((navigator as { standalone?: boolean }).standalone === true) return true;
  return window.matchMedia('(display-mode: standalone)').matches;
}

function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export type PwaInstallState =
  | { kind: 'hidden' }
  | { kind: 'android'; prompt: () => void }
  | { kind: 'ios' };

/**
 * Tracks PWA installability and exposes a stable state value for the banner.
 *
 * - `hidden`: already installed, or the user previously dismissed the banner.
 * - `android`: Chrome/Android deferred prompt is ready; call `prompt()` to trigger it.
 * - `ios`: iOS Safari, where no native prompt exists — show manual instructions.
 */
export function usePwaInstall(): PwaInstallState {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed());

  useEffect(() => {
    const syncDismissed = () => setDismissed(readDismissed());
    window.addEventListener('storage', syncDismissed);
    window.addEventListener('focus', syncDismissed);
    window.addEventListener(DISMISS_EVENT, syncDismissed);
    return () => {
      window.removeEventListener('storage', syncDismissed);
      window.removeEventListener('focus', syncDismissed);
      window.removeEventListener(DISMISS_EVENT, syncDismissed);
    };
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Hide banner once the app is installed via browser prompt.
  useEffect(() => {
    const handler = () => setDeferred(null);
    window.addEventListener('appinstalled', handler);
    return () => window.removeEventListener('appinstalled', handler);
  }, []);

  if (dismissed || isRunningStandalone()) return { kind: 'hidden' };

  if (deferred) {
    return {
      kind: 'android',
      prompt: () => {
        // The event prompts once; a second tap before userChoice settled used
        // to call prompt() again and leak its InvalidStateError rejection.
        setDeferred(null);
        deferred.prompt().catch(() => {});
      },
    };
  }

  if (isIos()) return { kind: 'ios' };

  return { kind: 'hidden' };
}

export function dismissInstallPrompt() {
  writeStorageText(STORAGE_KEYS.INSTALL_PROMPT_DISMISSED, '1');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DISMISS_EVENT));
  }
}
