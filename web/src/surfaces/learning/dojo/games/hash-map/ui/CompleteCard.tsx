import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBucketGame } from '../BucketGameProvider';
import { countLabel } from '@/lib/utils/plural';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect hashing!',
  2: 'Solid table work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useBucketGame();
  if (!game.complete) return null;

  const { level, state } = game;
  const stored = state.chains.reduce((total, chain) => total + chain.length, 0);
  const load = (stored / level.buckets).toFixed(2);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Three stars means the hash is right first time and the walk stops the moment the answer is
          known.
        </>
      }
      finale={<>Dojo complete — hashing and chaining are yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {countLabel(stored, 'key')} across {countLabel(level.buckets, 'bucket')} — load factor{' '}
        {load}. Every op cost one hash plus the length of one chain, never a scan of the table.
      </p>
    </DojoGameOutcome>
  );
}
