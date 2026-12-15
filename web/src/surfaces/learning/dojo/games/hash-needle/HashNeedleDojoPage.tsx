import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type NeedleLevel } from './engine/needle';
import {
  HASH_NEEDLE_GAME_ID,
  HashNeedleGameProvider,
  useNeedleGame,
} from './HashNeedleGameProvider';
import { NeedleBoard } from './ui/NeedleBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './hash-needle.css';

function HashNeedleDojoPageBody() {
  const game = useNeedleGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="default">needle: {level.pattern}</DojoBadge>
          <DojoBadge tone="muted">window #{state.windowHash}</DojoBadge>
        </>
      }
      board={<NeedleBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function HashNeedleDojoPage({
  gameId = HASH_NEEDLE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<NeedleLevel> = {}) {
  return (
    <HashNeedleGameProvider gameId={gameId} levels={levels}>
      <HashNeedleDojoPageBody />
    </HashNeedleGameProvider>
  );
}
