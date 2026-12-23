import { Suspense, useCallback, useEffect, useId, useState, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircleIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { preloadableLazy } from '@/shell/preloadableLazy';
import type { OrbitEntityType } from '@/lib/orbit/reactions';
import type { OrbitNucleusGlyph } from './OrbitAtom';
import { OrbitHead, orbitHeadMeta } from './OrbitHead';
import { orbitCopy } from './orbitCopy';
import { useOrbitPopover } from './useOrbitPopover';
import { useOrbitTrigger } from './useOrbitTrigger';
import './orbit.css';

const OrbitPanel = preloadableLazy(() => import('./OrbitPanel').then((m) => m.OrbitPanel));
const warmOrbit = () => void OrbitPanel.preload();

function stopHostBubble(event: SyntheticEvent) {
  event.stopPropagation();
}

/**
 * The reusable mount: a compact trigger with the thread's size, opening the
 * discussion in an anchored card (a bottom sheet on a phone). Drop it beside
 * any entity — problem header, lesson guide, memory-room toolbar, plan header —
 * with the entity's type and id. Renders nothing while the `orbit` flag is
 * off, and nothing for a guest until there is a comment to read.
 *
 * The panel chunk loads on first open, so every problem view pays for one
 * button and one small read.
 */
export function OrbitButton({
  entityType,
  entityId,
  title,
  nucleusGlyph,
  label,
  caption,
  variant = 'tool',
  className,
}: {
  readonly entityType: OrbitEntityType;
  readonly entityId: string;
  /** The entity's name, shown under the discussion title. */
  readonly title?: string | undefined;
  /** Inner SVG for the atom's centre — `() => glyphFor(item)` for a problem. */
  readonly nucleusGlyph?: OrbitNucleusGlyph | undefined;
  readonly label?: string;
  /** Visible word beside the icon — paints the 3D label used next to Guide. */
  readonly caption?: string;
  /** `chip` shows the count beside the icon (lesson guide). Caption also chips. */
  readonly variant?: 'tool' | 'chip';
  readonly className?: string;
}) {
  const state = useOrbitTrigger(entityType, entityId);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { triggerRef, panelRef, scrimRef, layout } = useOrbitPopover(open, close);
  const headingId = useId();

  // Signing out with the card open hides the trigger; the card goes with it.
  useEffect(() => {
    if (!state.visible) setOpen(false);
  }, [state.visible]);

  if (!state.visible) return null;

  // A comments-only entity can still hold a vote cast before it became one.
  const mine = state.signedIn && state.reactions ? (state.entry.snapshot?.mine ?? null) : null;
  const tooltip = label ?? orbitCopy.trigger(state.commentCount);
  const chip = variant === 'chip' || Boolean(caption);
  const sheet = layout?.placement === 'sheet';

  return (
    <>
      <Tooltip label={tooltip} side="bottom" className="shrink-0" disabled={open}>
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          className={cn(
            'orb-tool',
            chip && 'orb-tool--chip',
            caption && 'orb-tool--label',
            (open || mine !== null) && 'orb-tool--on',
            className,
          )}
          aria-label={tooltip}
          aria-expanded={open}
          aria-haspopup="dialog"
          onPointerEnter={warmOrbit}
          onFocus={warmOrbit}
          onClick={(event) => {
            event.stopPropagation();
            setOpen((current) => !current);
          }}
        >
          <MessageCircleIcon aria-hidden />
          {caption ? <span className="orb-tool__caption">{caption}</span> : null}
          {state.commentCount > 0 ? (
            <span className="orb-tool__badge">{state.commentCount}</span>
          ) : null}
        </button>
      </Tooltip>
      {open
        ? createPortal(
            <>
              {/* A portal still bubbles React events to the trigger's host: a
                  clickable toolbar strip or card would read a click on a vote
                  chip as its own and toggle the card shut. Keys still bubble:
                  the focus trap listens for Escape and Tab above. */}
              {sheet ? (
                <div
                  ref={scrimRef}
                  className="orb-scrim"
                  aria-hidden
                  onPointerDown={stopHostBubble}
                  onClick={(event) => {
                    stopHostBubble(event);
                    close();
                  }}
                />
              ) : null}
              {/* Focusable itself, so a click on plain text keeps focus in the
                  card and its trap, not on <body>. */}
              <div
                ref={panelRef}
                tabIndex={-1}
                className="orb-pop"
                style={layout?.style}
                data-placement={layout?.placement ?? 'below'}
                role="dialog"
                aria-modal="true"
                aria-labelledby={headingId}
                onClick={stopHostBubble}
                onPointerDown={stopHostBubble}
              >
                <OrbitHead
                  headingId={headingId}
                  meta={orbitHeadMeta(state, title)}
                  onClose={close}
                />
                <Suspense fallback={<p className="orb-pop__loading">{orbitCopy.loading}</p>}>
                  <OrbitPanel
                    entityType={entityType}
                    entityId={entityId}
                    nucleusGlyph={nucleusGlyph}
                  />
                </Suspense>
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
