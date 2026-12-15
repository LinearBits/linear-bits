import type { MouseEvent } from 'react';

/**
 * Props for a button that cannot act right now but must keep keyboard focus.
 *
 * Setting `disabled` on the button that has focus (Next on the last page, a
 * choice once it is picked) drops focus to <body>, so keyboard and
 * screen-reader users lose their place. `aria-disabled` announces the same
 * unavailable state while the button stays focusable, and the wrapped handler
 * ignores the press. Style the off state with `[aria-disabled='true']`
 * (Tailwind: `aria-disabled:`).
 *
 *   <button type="button" {...keepFocusWhenDisabled(atEnd, () => step(1))}>
 */
export function keepFocusWhenDisabled<T extends Element>(
  off: boolean,
  onClick: (event: MouseEvent<T>) => void,
): { 'aria-disabled': true | undefined; onClick: (event: MouseEvent<T>) => void } {
  return {
    'aria-disabled': off || undefined,
    onClick: (event) => {
      if (!off) onClick(event);
    },
  };
}
