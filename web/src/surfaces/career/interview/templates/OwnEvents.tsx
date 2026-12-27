import type { ReactNode, SyntheticEvent } from 'react';

const stop = (event: SyntheticEvent) => event.stopPropagation();

/**
 * For a dialog opened from a card on the board. React events bubble out of a portal, so
 * without this the board takes a press in the dialog as a press on the card, and drags it.
 */
export function OwnEvents({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className="contents"
      onPointerDown={stop}
      onPointerMove={stop}
      onPointerUp={stop}
      onClick={stop}
      onDoubleClick={stop}
      onContextMenu={stop}
      onWheel={stop}
      onPaste={stop}
      onKeyDown={(event) => {
        // The dialog's focus trap listens on the document, past where a stopped event gets.
        if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();
      }}
    >
      {children}
    </div>
  );
}
