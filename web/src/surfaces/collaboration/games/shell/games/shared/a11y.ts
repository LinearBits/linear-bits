import { useEffect, useRef, type RefObject } from 'react';
import { announce } from '@linearbits/sdk/ui';
import { focusLost } from '@linearbits/sdk/ui';

/**
 * Reads a result to screen readers once when it appears. Passing `null` between
 * rounds re-arms it, so the same outcome twice in a row is read twice.
 */
export function useAnnounceResult(message: string | null): void {
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (message === null) {
      said.current = null;
      return;
    }
    if (said.current === message) return;
    said.current = message;
    announce(message);
  }, [message]);
}

/**
 * When the viewer's next move opens and focus has been lost (it fell to the page
 * body when the control that held it went away, or sits on a control that is
 * now disabled), focuses `ref` itself or its first control matching `selector`,
 * so keyboard players never restart from the top of the page.
 */
export function useReclaimFocus(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  key: unknown = null,
  selector = 'button:not([disabled])',
): void {
  useEffect(() => {
    const host = ref.current;
    if (!active || !host) return;
    if (!focusLost() && !document.activeElement?.matches(':disabled')) return;
    const target = host.matches(selector) ? host : host.querySelector<HTMLElement>(selector);
    target?.focus({ preventScroll: true });
  }, [ref, active, key, selector]);
}
