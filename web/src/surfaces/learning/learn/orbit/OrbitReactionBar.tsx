import type { OrbitEntityType } from '@/lib/orbit/reactions';
import { ReactionChips } from '@/surfaces/learning/reactions/ReactionChips';
import { orbitReactionCounts } from './orbitCounts';
import { useOrbit } from './useOrbit';
import { useOrbitTrigger } from './useOrbitTrigger';

type OrbitReactionBarProps = {
  readonly entityType: OrbitEntityType;
  readonly entityId: string;
  readonly label?: string;
  readonly className?: string | undefined;
};

/**
 * The three vote chips for an entity whose votes live on its orbit — a memory
 * room's toolbar. Same chips as ContentReactionBar, but the counts and the
 * viewer's vote come from the orbit cache, so the chips, the discussion card
 * and the vote stamped on the viewer's next comment always agree.
 *
 * Signed-in only, and only where the entity takes votes: a guest has no vote
 * to cast, so there is nothing here for them. The chips mount behind that gate
 * because useOrbit reads on mount: with the `orbit` flag off, or for a guest,
 * nothing is fetched on their behalf.
 */
export function OrbitReactionBar(props: OrbitReactionBarProps) {
  const state = useOrbitTrigger(props.entityType, props.entityId);
  if (!state.visible || !state.signedIn || !state.reactions) return null;
  return <OrbitReactionChips {...props} />;
}

function OrbitReactionChips({
  entityType,
  entityId,
  label = 'React to this',
  className,
}: OrbitReactionBarProps) {
  const orbit = useOrbit(entityType, entityId);
  if (!orbit.snapshot) return null;
  return (
    <ReactionChips
      counts={orbitReactionCounts(orbit.snapshot)}
      mine={orbit.snapshot.mine}
      onSelect={(reaction) => void orbit.react(reaction)}
      label={label}
      busy={orbit.busy === 'reaction'}
      className={className}
    />
  );
}
