import { Fragment, useRef, useState, type ReactNode } from 'react';
import { Btn } from '@linearbits/design/ui/formControls';

/** Closing a template dialog asks first when answers would be lost. */
export function useLeaveTemplate(
  answered: boolean,
  onClose: () => void,
): {
  /** For every way out: Escape, the backdrop and the close button. */
  readonly leave: () => void;
  /** Goes in place of what the footer holds, while the question is open. */
  readonly question: ReactNode;
} {
  const [asking, setAsking] = useState(false);
  const cameFrom = useRef<Element | null>(null);
  const stay = () => {
    setAsking(false);
    if (cameFrom.current instanceof HTMLElement) cameFrom.current.focus();
  };
  const leave = () => {
    if (asking) stay();
    else if (answered) {
      cameFrom.current = document.activeElement;
      setAsking(true);
    } else onClose();
  };
  const question = asking ? (
    // Keyed, or React reuses the buttons that were there and `autoFocus` never runs.
    <Fragment key="leave">
      <p role="alert" className="m-0 me-auto text-[13px] text-ink">
        Close without using a template? Your answers will be lost.
      </p>
      <Btn variant="danger" onClick={onClose}>
        Discard answers
      </Btn>
      <Btn autoFocus variant="primary" onClick={stay}>
        Keep editing
      </Btn>
    </Fragment>
  ) : null;
  return { leave, question };
}
