import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { operatorCount } from '../engine/postfix';
import { usePostfixGame } from '../PostfixGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect reduction!',
  2: 'Solid one-pass scan',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = usePostfixGame();
  if (!game.complete) return null;

  const { level, state, peak, actions } = game;
  const answer = state.stack[0];
  const ops = operatorCount(level);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: push only operands, pop the top into the slot the scan
          direction dictates, and reduce with the true result.
        </>
      }
      finale={<>Dojo complete — the postfix reduce is yours now!</>}
    >
      {level.mode === 'evaluate' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {level.tokens.join(' ')} comes to {answer?.label}. {countLabel(ops, 'operator')}, each one
          popping two and pushing one, and the stack never stood taller than{' '}
          {countLabel(peak, 'item')}.
        </p>
      ) : level.mode === 'tree' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The root reads {answer?.label} and evaluates to {answer?.value}. Every operator node holds
          exactly the two items popped for it — right child first, then left — which is why evaluate
          can recurse bottom-up and land on the same number.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {level.tokens.join(' ')} read from the end becomes {answer?.label}. Each operator joined
          the two strings on top — left first, because the right-to-left scan pushes the left
          operand last — and the stack never stood taller than {countLabel(peak, 'item')}.
        </p>
      )}
    </DojoGameOutcome>
  );
}
