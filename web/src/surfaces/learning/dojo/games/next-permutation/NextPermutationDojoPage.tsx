import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type PermuteLevel } from './engine/permute';
import {
  NextPermutationGameProvider,
  PERMUTE_GAME_ID,
  useNextPermutationGame,
} from './NextPermutationGameProvider';
import { NextPermutationBoard } from './ui/NextPermutationBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './next-permutation.css';

/** Which of the recipe's three scans the run is on. */
const SCAN_INDEX = { dip: 1, successor: 2, flip: 3, done: 3 } as const;

function NextPermutationDojoPageBody() {
  const game = useNextPermutationGame();
  const { phase, swaps, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">scan {SCAN_INDEX[phase]}/3</DojoBadge>
          <DojoBadge tone="default">{countLabel(swaps, 'swap')}</DojoBadge>
        </>
      }
      board={<NextPermutationBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function NextPermutationDojoPage({
  gameId = PERMUTE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<PermuteLevel> = {}) {
  return (
    <NextPermutationGameProvider gameId={gameId} levels={levels}>
      <NextPermutationDojoPageBody />
    </NextPermutationGameProvider>
  );
}
