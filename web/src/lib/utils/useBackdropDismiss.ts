import { useRef, type MouseEvent } from 'react';

/**
 * Click-to-close handlers for a full-screen dialog backdrop.
 *
 * A press that starts inside the panel (selecting text in a field) and ends on
 * the backdrop dispatches its `click` on the backdrop, their common ancestor.
 * A plain `onClick={onClose}` therefore closed the dialog, and what was typed
 * in it, at the end of a text selection.
 */
export function useBackdropDismiss<T extends Element>(onDismiss: () => void) {
  const pressedInside = useRef(false);
  return {
    onMouseDown: (event: MouseEvent<T>) => {
      pressedInside.current = event.target !== event.currentTarget;
    },
    onClick: () => {
      const inside = pressedInside.current;
      pressedInside.current = false;
      if (!inside) onDismiss();
    },
  };
}
