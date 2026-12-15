import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type SidesLevel } from './engine/sides';
import {
  PrefixSuffixGameProvider,
  SIDES_GAME_ID,
  usePrefixSuffixGame,
} from './PrefixSuffixGameProvider';
import { PrefixSuffixBoard } from './ui/PrefixSuffixBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './prefix-suffix.css';

function PrefixSuffixDojoPageBody() {
  const game = usePrefixSuffixGame();
  const { state, level, finals, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">pass {state.pass}/2</DojoBadge>
          <DojoBadge tone="default">
            {finals}/{level.nums.length} final
          </DojoBadge>
        </>
      }
      board={<PrefixSuffixBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function PrefixSuffixDojoPage({
  gameId = SIDES_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<SidesLevel> = {}) {
  return (
    <PrefixSuffixGameProvider gameId={gameId} levels={levels}>
      <PrefixSuffixDojoPageBody />
    </PrefixSuffixGameProvider>
  );
}
