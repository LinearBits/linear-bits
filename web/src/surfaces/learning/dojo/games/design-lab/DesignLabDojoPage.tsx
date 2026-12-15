import { useCallback } from 'react';
import { playDojoTone } from '@/store/dojo/dojoAudio';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoGameIntro, DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
import {
  useDojoLevelSet,
  type DojoGameInstanceProps,
} from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import {
  buildDesignLabArcadeLevels,
  DESIGN_LAB_DEFAULT_SPEC,
  type DesignLabLevel,
} from '@/surfaces/learning/dojo/problem-arcade/levels/designLabLevels';
import { designLabChoiceIndex, designLabKeys } from './designLabKeys';

const DEFAULT_LEVELS = buildDesignLabArcadeLevels(DESIGN_LAB_DEFAULT_SPEC);

export function DesignLabDojoPage({
  gameId = 'design-lab',
  levels = DEFAULT_LEVELS,
}: DojoGameInstanceProps<DesignLabLevel> = {}) {
  const levelSet = useDojoLevelSet(levels);
  const shell = useDojoGameShell({ gameId, ...levelSet });
  const { level, levelId, actions, setActions, setError, setMessage, complete } = shell;
  const [stepAt, setStepAt] = useLevelScopedState(levelId, () => 0);
  const step = level.steps[Math.min(stepAt, level.steps.length - 1)]!;
  const keys = designLabKeys(step.choices.length);

  const resetLevel = useCallback(() => {
    shell.resetShell();
    setStepAt(0);
  }, [setStepAt, shell]);

  const choose = useCallback(
    (choice: number) => {
      if (complete || choice >= step.choices.length) return;
      if (choice !== step.correct) {
        shell.failAction(step.mistake);
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setError(false);
      setStepAt(stepAt + 1);
      playDojoTone(spent - 1);
      if (stepAt + 1 === level.steps.length) {
        shell.finishLevel(spent, `${step.feedback} Result: ${level.result}.`);
      } else {
        setMessage(step.feedback);
      }
    },
    [actions, complete, level, setActions, setError, setMessage, setStepAt, shell, step, stepAt],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return shell.handleCompleteKey(key, resetLevel);
      if (key === 'Escape') {
        resetLevel();
        return true;
      }
      if (key === '[' || key === ']') {
        shell.stepLevel(key === '[' ? -1 : 1);
        return true;
      }
      const choice = designLabChoiceIndex(key, step.choices.length);
      if (choice !== null) {
        choose(choice);
        return true;
      }
      return false;
    },
    [choose, complete, resetLevel, shell, step.choices.length],
  );

  const game = { ...shell, ...levelSet, gameId, handleKey, resetLevel };

  return (
    <DojoGamePage
      game={game}
      controls={keys}
      guidedAction={null}
      status={
        <>
          <DojoBadge tone="default">
            move {Math.min(stepAt + 1, level.steps.length)}/{level.steps.length}
          </DojoBadge>
        </>
      }
      board={
        <section className="design-lab-board mx-auto flex w-full max-w-4xl flex-col gap-4 rounded-2xl border border-edge bg-panel p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-base text-ink">{step.call}</strong>
            <span className="text-xs font-semibold uppercase tracking-widest text-ink2">
              Design Lab
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {step.state.map(({ label, value }) => (
              <div key={label} className="rounded-xl border border-edge bg-panel2 px-3 py-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-ink2">
                  {label}
                </div>
                <div className="mt-1 break-words font-mono text-sm text-ink">{value}</div>
              </div>
            ))}
          </div>
          <p className="text-base font-semibold text-ink">{step.prompt}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {step.choices.map((choice, index) => (
              <button
                key={`${index}-${choice}`}
                type="button"
                disabled={complete}
                onClick={(event) => {
                  // The next step reuses this button's slot: a focused choice
                  // would answer it on the next Enter or Space.
                  if (event.detail > 0) event.currentTarget.blur();
                  choose(index);
                }}
                className="rounded-xl border border-edge bg-panel2 px-4 py-3 text-left text-sm font-semibold text-ink transition hover:border-accent hover:bg-accent/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
              >
                <span className="mr-3 text-ink2">{index + 1}</span>
                {choice}
              </button>
            ))}
          </div>
        </section>
      }
      message={
        <DojoMessage tone={shell.error ? 'bad' : 'neutral'}>
          {shell.message ?? 'Choose the move that keeps the design invariant true.'}
        </DojoMessage>
      }
    >
      <DojoGameIntro
        game={game}
        keys={keys}
        detail="Read the live state, apply the next call, and keep the invariant through every move."
      />
      {complete && (
        <DojoGameOutcome
          game={game}
          titles={{ 3: 'Invariant held!', 2: 'Good design work', 1: 'Level complete' }}
          tip="Each wrong move costs an action. Read the state before choosing."
          finale="Design Lab complete — every operation kept its contract."
          summary={`Result: ${level.result}`}
        />
      )}
    </DojoGamePage>
  );
}
