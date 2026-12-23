/**
 * What the room sees while someone presents: a banner naming the presenter
 * and the slide, with "Stop following" (or "Follow" after stopping), the
 * presenter's spotlight, the slide caption as each slide arrives, and the
 * blank screen when the presenter blanks theirs.
 */
import { useEffect } from 'react';
import { PresentationIcon } from 'lucide-react';
import { screenRect, type Viewport } from './ideaBoardCamera';
import type { BoardAudience } from './useBoardAudience';
import './idea-board-present.css';

export function IdeaBoardAudience({
  audience,
  viewport,
}: {
  audience: BoardAudience;
  viewport: Viewport;
}) {
  const { live, mode, samePage, follow, stop } = audience;
  const following = mode === 'follow';

  // Esc on the board (not in a field or a dialog) stops following.
  useEffect(() => {
    if (!following) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target as Element | null;
      if (
        target?.closest?.(
          'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]',
        )
      )
        return;
      stop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [following, stop]);

  if (!live) return null;
  const spot = following && samePage && live.spot ? screenRect(live.spot, viewport) : null;
  return (
    <div className="idea-audience" data-following={following || undefined}>
      {spot ? (
        <div
          className="idea-present__spot"
          style={{
            left: spot.x - 14,
            top: spot.y - 14,
            width: spot.width + 28,
            height: spot.height + 28,
          }}
          aria-hidden="true"
        />
      ) : null}
      {following && live.blank ? <div className="idea-audience__blank" aria-hidden="true" /> : null}
      {following && !live.blank ? (
        <div
          key={`${live.slideId}:${live.title}`}
          className="idea-present__caption idea-audience__caption"
          aria-hidden="true"
        >
          <span>{live.eyebrow}</span>
          <strong>{live.title}</strong>
        </div>
      ) : null}
      <div className="idea-audience__banner nodrag" role="status">
        <span className="idea-audience__live" aria-hidden="true" />
        <PresentationIcon size={14} aria-hidden="true" />
        <span className="idea-audience__who">
          <strong>{live.name}</strong> is presenting
        </span>
        <span className="idea-audience__where">
          {live.index + 1}/{live.total}
          {live.title ? ` · ${live.title}` : ''}
        </span>
        {following ? (
          <button tabIndex={0} type="button" onClick={stop} title="Look around on your own (Esc)">
            Stop following
          </button>
        ) : (
          <button tabIndex={0} type="button" data-primary="" onClick={follow}>
            Follow
          </button>
        )}
      </div>
    </div>
  );
}
