import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { replaceAppUrl } from '@/hooks/appRoute';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { useTimedKey } from '@/lib/hooks/useTimedKey';
import { isEditableTarget } from '@/lib/utils/keyboard';

export function readViewerValue(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeViewerValue(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Blocked storage: the choice lasts for this visit.
  }
}

/** A per-viewer presentation choice, remembered in this browser only. */
export function useViewerChoice<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): readonly [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const stored = readViewerValue(key);
    return allowed.find((option) => option === stored) ?? fallback;
  });
  const choose = useCallback(
    (next: T) => {
      setValue(next);
      writeViewerValue(key, next);
    },
    [key],
  );
  return [value, choose] as const;
}

/** A per-viewer on/off preference, remembered in this browser only. */
export function useViewerFlag(
  key: string,
  fallback: boolean,
): readonly [boolean, (next: boolean) => void] {
  const [value, setValue] = useState(() => {
    const stored = readViewerValue(key);
    return stored === '1' ? true : stored === '0' ? false : fallback;
  });
  const set = useCallback(
    (next: boolean) => {
      setValue(next);
      writeViewerValue(key, next ? '1' : '0');
    },
    [key],
  );
  return [value, set] as const;
}

/** A short-lived "done" state (Copied, Link copied) whose timer stops with the component. */
export function useFlash(ms: number): readonly [boolean, () => void] {
  const { key, mark } = useTimedKey<true>(ms);
  const flash = useCallback(() => mark(true), [mark]);
  return [key !== null, flash] as const;
}

/** A bare key press meant for the page: not typed into a field, not a chord, not a held repeat. */
function isPageKey(event: KeyboardEvent, key: string): boolean {
  if (event.key !== key || event.defaultPrevented || event.repeat) return false;
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  return !isEditableTarget(event.target);
}

/**
 * A dialog that holds the keyboard, unless `inside` lives in it: an
 * `aria-modal` one, or an open native `<dialog>` (a figure lightbox) the key was pressed in.
 */
function modalAbove(target: EventTarget | null, inside?: Element | null): boolean {
  const modal =
    document.querySelector('[aria-modal="true"]') ??
    (target instanceof Element ? target.closest('dialog[open]') : null);
  return modal !== null && !(inside && modal.contains(inside));
}

/**
 * "/" moves focus to the page's main search box, unless the reader is already
 * typing somewhere, the box is hidden (`enabled` false), or a dialog above it holds focus.
 */
export function useSlashFocus(ref: RefObject<HTMLInputElement | null>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (!isPageKey(event, '/')) return;
      const input = ref.current;
      if (!input?.isConnected || modalAbove(event.target, input)) return;
      event.preventDefault();
      input.focus();
      input.select();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [ref, enabled]);
}

/**
 * A single-key page shortcut (`n` for the page's create action). It stays out
 * of the way while someone types, holds a modifier, or a dialog is open; the
 * matching control carries `aria-keyshortcuts`.
 */
export function usePageKey(key: string, action: () => void, enabled = true) {
  const actionRef = useRef(action);
  actionRef.current = action;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (!isPageKey(event, key) || modalAbove(event.target)) return;
      event.preventDefault();
      actionRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [key, enabled]);
}

/** While `active`, closing or reloading the browser tab asks first. */
export function useBeforeUnload(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [active]);
}

/** Resolves to whether the unsaved work on screen may be left. */
export type LeaveGuard = () => Promise<boolean>;

export function askToDiscard(question: string): Promise<boolean> {
  return requestConfirm({
    title: 'Discard changes?',
    body: question,
    confirmLabel: 'Discard changes',
    cancelLabel: 'Keep editing',
  });
}

export function useDiscardGuard(
  dirty: boolean,
  question: string,
  onLeaveGuardChange: ((guard: LeaveGuard | null) => void) | undefined,
): LeaveGuard {
  useBeforeUnload(dirty);
  const confirmDiscard = useCallback(
    async () => !dirty || askToDiscard(question),
    [dirty, question],
  );
  useLayoutEffect(() => {
    onLeaveGuardChange?.(confirmDiscard);
    return () => onLeaveGuardChange?.(null);
  }, [confirmDiscard, onLeaveGuardChange]);
  return confirmDiscard;
}

/** Focus fell to the page body because the focused control left the page. */
export function focusWasLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}

/** One query parameter of the current address, or null. */
export function readQueryParam(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

/**
 * Writes view state into the address in place (no history entry), so a reload
 * or a shared link opens the same view. Null removes a parameter; every other
 * parameter stays as it was.
 */
export function writeQueryParams(patch: Readonly<Record<string, string | null>>) {
  const url = new URL(window.location.href);
  for (const [name, value] of Object.entries(patch)) {
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
  }
  replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
}
