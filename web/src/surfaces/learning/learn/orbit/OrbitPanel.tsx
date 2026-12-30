import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeftIcon, LogInIcon } from 'lucide-react';
import { SkeletonText } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import {
  ORBIT_REACTIONS,
  orbitOffersReactions,
  orbitReactionMeta,
  type OrbitEntityType,
} from '@/lib/orbit/reactions';
import type { OrbitElectron, OrbitSnapshot } from '@/platform';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import { ProfileCharacterAvatar } from '@/shell/ProfileCharacterAvatar';
import { ReactionChips, ReactionGlyph } from '@/surfaces/learning/reactions/ReactionChips';
import { OrbitAtom, type OrbitNucleusGlyph } from './OrbitAtom';
import { OrbitComments } from './OrbitComments';
import { OrbitComposer } from './OrbitComposer';
import { orbitCopy } from './orbitCopy';
import { orbitReactionCounts } from './orbitCounts';
import { useOrbit } from './useOrbit';
import './orbit.css';

/** How long a just-posted or just-picked comment keeps its highlight. */
const HIGHLIGHT_MS = 2400;
/** Faces in the "who reacted" stack beside the chips. */
const FACE_STACK = 3;
/** The atom's size before the stage has been measured (and in tests, never). */
const ATOM_FALLBACK = 300;

/**
 * The discussion for one entity: how it landed (signed-in only), the composer,
 * and the thread. Data and writes come from useOrbit; this component only
 * decides what to show.
 *
 * - A guest reads the thread and gets one sign-in call to action. No vote
 *   chips and no vote counts: there is nothing they could do with either.
 * - Plan templates and articles are comments only (`orbitOffersReactions`).
 * - "See who reacted" swaps the thread for the atom: every reactor's face on
 *   the shell they chose, with a plain list under it for screen readers.
 */
export function OrbitPanel(props: OrbitPanelProps) {
  return <OrbitThread key={`${props.entityType}:${props.entityId}`} {...props} />;
}

interface OrbitPanelProps {
  readonly entityType: OrbitEntityType;
  readonly entityId: string;
  readonly nucleusGlyph?: OrbitNucleusGlyph | undefined;
  /** `inline` grows with the page (an article's closing section); `popover` scrolls inside. */
  readonly variant?: 'popover' | 'inline';
  readonly className?: string;
}

function OrbitThread({
  entityType,
  entityId,
  nucleusGlyph,
  variant = 'popover',
  className,
}: OrbitPanelProps) {
  const orbit = useOrbit(entityType, entityId);
  const auth = useAuthOptional();
  const [view, setView] = useState<'comments' | 'people'>('comments');
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const { snapshot, entry } = orbit;
  const reactions = orbitOffersReactions(entityType);
  const showVotes = reactions && orbit.signedIn;

  useEffect(() => {
    if (!highlightId) return;
    const timer = window.setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [highlightId]);

  // A guest has no people view to be on (it hangs off the vote chips).
  useEffect(() => {
    if (!showVotes) setView('comments');
  }, [showVotes]);

  const signIn = () => openAuthDialog({ tab: 'signup', source: 'orbit' });

  if (entry.status === 'paused' && !snapshot) {
    return (
      <div className={cn('orb-panel', className)} data-variant={variant}>
        <p className="orb-notice" role="status">
          {orbitCopy.paused}
        </p>
      </div>
    );
  }
  if (entry.status === 'error' && !snapshot) {
    return (
      <div className={cn('orb-panel', className)} data-variant={variant}>
        <p className="orb-notice orb-notice--bad" role="alert">
          {orbitCopy.unavailable}
          <button tabIndex={0} type="button" className="orb-notice__action" onClick={orbit.reload}>
            {orbitCopy.retry}
          </button>
        </p>
      </div>
    );
  }
  if (!snapshot) {
    return (
      <div className={cn('orb-panel', className)} data-variant={variant}>
        <div className="orb-panel__loading" role="status" aria-label={orbitCopy.loading}>
          <SkeletonText lines={4} />
        </div>
      </div>
    );
  }

  const counts = orbitReactionCounts(snapshot);
  const total = counts['locks-in'] + counts['over-the-top'] + counts['hard-to-picture'];
  const mineMeta = snapshot.mine ? orbitReactionMeta(snapshot.mine) : null;

  return (
    <div className={cn('orb-panel', className)} data-variant={variant} data-view={view}>
      {showVotes ? (
        <section className="orb-react" aria-label={orbitCopy.reactionsLabel}>
          <p className="orb-react__prompt" aria-live="polite">
            {mineMeta ? orbitCopy.reactPromptMine(mineMeta.label) : orbitCopy.reactPrompt}
          </p>
          <div className="orb-react__row">
            <ReactionChips
              counts={counts}
              mine={snapshot.mine}
              onSelect={(reaction) => void orbit.react(reaction)}
              label={orbitCopy.pickerLabel}
              busy={orbit.busy === 'reaction'}
              className="orb-react__chips"
            />
            {total > 0 ? (
              <button
                tabIndex={0}
                type="button"
                className="orb-react__people"
                aria-pressed={view === 'people'}
                onClick={() => setView((current) => (current === 'people' ? 'comments' : 'people'))}
              >
                <FaceStack electrons={snapshot.electrons} />
                <span>{orbitCopy.peopleShow(total)}</span>
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {orbit.writeError ? (
        <p className="orb-notice orb-notice--bad orb-panel__error" role="alert">
          {orbit.writeError}
          <button
            tabIndex={0}
            type="button"
            className="orb-notice__action"
            onClick={orbit.dismissError}
          >
            {orbitCopy.dismiss}
          </button>
        </p>
      ) : null}

      {view === 'people' && showVotes ? (
        <OrbitPeople
          snapshot={snapshot}
          viewerId={orbit.viewerId}
          nucleusGlyph={nucleusGlyph}
          onBack={() => setView('comments')}
          onPickElectron={(electron) => {
            if (!electron.commentId) return;
            setView('comments');
            setHighlightId(electron.commentId);
          }}
        />
      ) : (
        <>
          {orbit.signedIn ? (
            <OrbitComposer
              avatarSeed={auth?.profile?.avatar_seed ?? ''}
              busy={orbit.busy === 'comment'}
              onPost={async (body) => {
                const posted = await orbit.postComment(body);
                if (posted) setHighlightId(posted);
                return Boolean(posted);
              }}
            />
          ) : null}
          <OrbitComments
            comments={snapshot.comments}
            count={snapshot.commentCount}
            canModerate={snapshot.canModerate}
            showVotes={showVotes}
            busy={orbit.busy === 'comment' || orbit.busy === 'more'}
            hasMore={Boolean(snapshot.nextBefore && snapshot.nextBeforeId)}
            highlightId={highlightId}
            signedIn={orbit.signedIn}
            onEdit={orbit.editComment}
            onDelete={orbit.deleteComment}
            onLoadMore={() => void orbit.loadMore()}
          />
        </>
      )}

      {!orbit.signedIn ? (
        <div className="orb-join">
          <span className="orb-join__icon" aria-hidden>
            <LogInIcon />
          </span>
          <p className="orb-join__text">
            <strong>{orbitCopy.joinTitle}</strong>
            <span>{orbitCopy.joinBody(reactions)}</span>
          </p>
          <button tabIndex={0} type="button" className="orb-join__action" onClick={signIn}>
            {orbitCopy.signIn}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function FaceStack({ electrons }: { readonly electrons: readonly OrbitElectron[] }) {
  const faces = electrons.slice(0, FACE_STACK);
  if (!faces.length) return null;
  return (
    <span className="orb-faces" aria-hidden>
      {faces.map((electron) => (
        <span key={electron.profileId} className="orb-faces__face">
          <ProfileCharacterAvatar seed={electron.avatarSeed} size={20} decorative />
        </span>
      ))}
    </span>
  );
}

function OrbitPeople({
  snapshot,
  viewerId,
  nucleusGlyph,
  onBack,
  onPickElectron,
}: {
  readonly snapshot: OrbitSnapshot;
  readonly viewerId: string | null;
  readonly nucleusGlyph?: OrbitNucleusGlyph | undefined;
  readonly onBack: () => void;
  readonly onPickElectron: (electron: OrbitElectron) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [fitted, setFitted] = useState(0);

  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const measure = () => {
      const next = Math.floor(Math.min(node.clientWidth, 320));
      setFitted((current) => (Math.abs(current - next) < 2 ? current : Math.max(0, next)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="orb-people" aria-label={orbitCopy.peopleTitle}>
      <button tabIndex={0} type="button" className="orb-people__back" onClick={onBack}>
        <ArrowLeftIcon aria-hidden />
        {orbitCopy.peopleBack}
      </button>
      <div ref={stageRef} className="orb-people__stage">
        <OrbitAtom
          snapshot={snapshot}
          viewerId={viewerId}
          nucleusGlyph={nucleusGlyph}
          mine={snapshot.mine}
          readOnly
          size={fitted > 0 ? fitted : ATOM_FALLBACK}
          onPickElectron={onPickElectron}
        />
      </div>
      <ul className="orb-people__list">
        {ORBIT_REACTIONS.map((meta) => {
          const people = snapshot.electrons.filter((electron) => electron.reaction === meta.key);
          const extra = snapshot.overflow[meta.key] ?? 0;
          if (!people.length && !extra) return null;
          return (
            <li key={meta.key} className="orb-people__row" data-reaction={meta.key}>
              <span className="orb-people__vote">
                <ReactionGlyph reaction={meta.key} active />
                {meta.label}
              </span>
              <span className="orb-people__names">
                {people
                  .map((electron) =>
                    electron.profileId === viewerId
                      ? orbitCopy.you
                      : electron.displayName || orbitCopy.formerLearner,
                  )
                  .join(', ')}
                {extra ? ` ${orbitCopy.overflow(extra)}` : ''}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
