import { offerAt, type SackLevel, type SackState } from './sack';

export type SackGuidedAction = { key: string; label: string; action: string };

export function guidedActionForSack(level: SackLevel, state: SackState): SackGuidedAction | null {
  if (state.done) return null;

  if (state.direction === null) {
    return level.mode === 'once'
      ? { key: 'ArrowLeft', label: '←', action: 'start the right-to-left sweep' }
      : { key: 'ArrowRight', label: '→', action: 'start the left-to-right sweep' };
  }

  const offer = offerAt(level, state);
  if (!offer || state.cursor === null) return null;

  if (offer.improves) {
    return {
      key: 't',
      label: 't',
      action:
        level.mode === 'once'
          ? `write the better value at dp[${state.cursor}]`
          : `add the new combinations into dp[${state.cursor}]`,
    };
  }

  return { key: 's', label: 's', action: `skip dp[${state.cursor}]; it cannot improve` };
}
