import type { MouseEvent } from 'react';
import { MessagesSquareIcon, XIcon } from 'lucide-react';
import { orbitCopy } from './orbitCopy';
import type { OrbitTriggerState } from './useOrbitTrigger';

/** "Two sum · 4 comments · 3 reactions" — votes only for someone who can cast one. */
export function orbitHeadMeta(state: OrbitTriggerState, title?: string): string {
  const parts: string[] = [];
  if (title?.trim()) parts.push(title.trim());
  if (state.entry.snapshot) {
    parts.push(orbitCopy.metaComments(state.commentCount));
    if (state.signedIn && state.reactions && state.reactionCount > 0) {
      parts.push(orbitCopy.metaReactions(state.reactionCount));
    }
  }
  return parts.join(' · ');
}

/**
 * The discussion's title row. Rendered by the popover shell (outside the lazy
 * panel chunk, so the close button exists before the thread loads) and by the
 * inline section on an article.
 */
export function OrbitHead({
  headingId,
  meta,
  onClose,
  as: Heading = 'h2',
}: {
  readonly headingId: string;
  readonly meta: string;
  readonly onClose?: () => void;
  readonly as?: 'h2' | 'h3';
}) {
  // Closes on the click, not the press: a sheet gone at pointerdown let the
  // tap's click land on whatever sat under the X (as the scrim already does).
  const dismiss = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onClose?.();
  };
  return (
    <header className="orb-head">
      <span className="orb-head__icon" aria-hidden>
        <MessagesSquareIcon />
      </span>
      <div className="orb-head__text">
        <Heading id={headingId} className="orb-head__title">
          {orbitCopy.title}
        </Heading>
        {meta ? <p className="orb-head__meta">{meta}</p> : null}
      </div>
      {onClose ? (
        <button
          tabIndex={0}
          type="button"
          className="orb-head__close"
          aria-label={orbitCopy.close}
          data-orbit-initial-focus=""
          onClick={dismiss}
        >
          <XIcon aria-hidden />
        </button>
      ) : null}
    </header>
  );
}
