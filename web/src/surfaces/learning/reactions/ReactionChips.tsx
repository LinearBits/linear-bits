import { SCENE_REACTIONS, type SceneReactionId } from '@/store/persistence/scenePreferences';
import { cn } from '@/lib/utils/cn';
import './content-reaction-bar.css';

export function ReactionGlyph({
  reaction,
  active = false,
}: {
  readonly reaction: SceneReactionId;
  readonly active?: boolean;
}) {
  const fillAlpha = active ? '0.32' : '0.16';
  switch (reaction) {
    case 'locks-in':
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M8.85 1.75 3.6 8.6h3.85l-.9 5.65 5.85-6.85H8.45l.4-5.65Z"
            fill="currentColor"
            fillOpacity={fillAlpha}
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'over-the-top':
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M8.6 1.8c.2 2.1-1.3 3.2-1.3 4.8 0 1 .75 1.65 1.6 1.65 1.1 0 1.75-.9 1.85-1.95 1.65 1.15 2.5 2.8 2.5 4.55a5.25 5.25 0 1 1-10.5 0c0-2.55 1.6-4.7 3.7-5.85-.15 1.05.35 1.85 1.05 2.2.15-1.95 1.1-3.65 1.1-5.4Z"
            fill="currentColor"
            fillOpacity={fillAlpha}
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'hard-to-picture':
      return (
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M2.25 8s2.15-3.9 5.75-3.9S13.75 8 13.75 8s-2.15 3.9-5.75 3.9S2.25 8 2.25 8Z"
            fill="currentColor"
            fillOpacity={fillAlpha}
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <circle cx="8" cy="8" r="1.65" stroke="currentColor" strokeWidth="1.2" />
          <path d="M3 13 13 3" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </svg>
      );
  }
}

export type ReactionCounts = Readonly<Record<SceneReactionId, number>>;

/**
 * The three recall votes as toggle chips. Presentation only: the scene and
 * animation bar (content_reactions) and the orbit bar (problems, lessons,
 * rooms) own the data and pass counts, the viewer's vote and the toggle.
 *
 * Callers render this for a signed-in viewer only. A chip is a vote to cast;
 * someone who cannot cast one has nothing to read here either.
 */
export function ReactionChips({
  counts,
  mine,
  onSelect,
  variant = 'compact',
  label,
  busy = false,
  retry,
  className,
}: {
  readonly counts: ReactionCounts;
  readonly mine: SceneReactionId | null;
  readonly onSelect: (reaction: SceneReactionId) => void;
  readonly variant?: 'scene' | 'compact';
  readonly label: string;
  readonly busy?: boolean;
  readonly retry?: (() => void) | undefined;
  readonly className?: string | undefined;
}) {
  const scene = variant === 'scene';
  return (
    <div
      className={cn(
        'content-reaction-bar',
        scene &&
          'illustration-photo-gallery__scene-reactions content-reaction-bar--scene nowheel nodrag',
        className,
      )}
      role="group"
      aria-label={label}
      aria-busy={busy || undefined}
    >
      <div
        className={
          scene ? 'illustration-photo-gallery__scene-reaction-chips' : 'content-reaction-bar__chips'
        }
      >
        {SCENE_REACTIONS.map((reaction) => {
          const active = mine === reaction.id;
          const count = counts[reaction.id] ?? 0;
          const peopleLabel = count === 1 ? '1 person' : `${count} people`;
          const tipText = `${reaction.label} (${peopleLabel}) — ${reaction.description}`;
          return (
            <button
              tabIndex={0}
              key={reaction.id}
              type="button"
              className={
                scene
                  ? 'illustration-photo-gallery__scene-reaction-chip nowheel nodrag'
                  : 'content-reaction-bar__chip'
              }
              data-reaction={reaction.id}
              data-tone={reaction.tone}
              data-tip={tipText}
              aria-label={tipText}
              aria-pressed={active}
              disabled={busy}
              title={tipText}
              onClick={() => onSelect(reaction.id)}
            >
              <ReactionGlyph reaction={reaction.id} active={active} />
              {!scene ? (
                <>
                  <span className="content-reaction-bar__word">{reaction.shortLabel}</span>
                  <small
                    className="content-reaction-bar__count"
                    data-has-count={count > 0 ? '' : undefined}
                    aria-label={peopleLabel}
                  >
                    {count}
                  </small>
                </>
              ) : null}
            </button>
          );
        })}
      </div>
      <span className="sr-only" role="status">
        {busy ? 'Saving reaction…' : null}
      </span>
      {retry ? (
        <div role="alert" className="content-reaction-bar__error">
          Could not save reaction.
          <button tabIndex={0} type="button" onClick={retry}>
            Retry
          </button>
        </div>
      ) : null}
    </div>
  );
}
