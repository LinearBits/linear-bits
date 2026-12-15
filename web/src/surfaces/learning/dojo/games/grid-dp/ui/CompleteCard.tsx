import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { interiorCount, readAnswer, type WeaveLevel, type WeaveMode } from '../engine/weave';
import { useWeaveGame } from '../WeaveGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Flawless weave!',
  2: 'Solid loom work',
  1: 'Level complete',
};

/** What this floor's finished table actually says — one sentence per mode. */
const ANSWER: Record<WeaveMode, (value: number, level: WeaveLevel) => string> = {
  // A floor can end up with a single surviving route, so the verb agrees too.
  paths: (value) =>
    `${countLabel(value, 'route')} ${value === 1 ? 'runs' : 'run'} from the first square to the last.`,
  lcs: (value, level) =>
    `“${level.left.join('')}” and “${level.top.join('')}” share a run of ${countLabel(value, 'letter')}.`,
  edit: (value, level) =>
    `Turning “${level.left.join('')}” into “${level.top.join('')}” takes ${countLabel(value, 'edit')}.`,
  square: (value) =>
    `The largest solid block on this floor has side ${value} — read as the biggest number anywhere in the table, not off the last square alone.`,
  minpath: (value) => `The cheapest run across the floor costs ${value}.`,
};

export function CompleteCard() {
  const game = useWeaveGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const answer = readAnswer(level, state);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wrong keys: a square costs exactly one action, so read its own rule
          before you press.
        </>
      }
      finale={<>Dojo complete — 2-D tables are yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {ANSWER[level.mode](answer.value, level)}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        You wove {countLabel(interiorCount(level), 'square')}, and not one of them looked further
        back than the three neighbours already standing behind it. Filling the table in dependency
        order is what makes that possible.
      </p>
    </DojoGameOutcome>
  );
}
