import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, windowWidth, type ThresholdLevel } from './engine/threshold';
import {
  THRESHOLD_GAME_ID,
  ThresholdGameProvider,
  useThresholdGame,
} from './ThresholdGameProvider';
import { ThresholdBoard } from './ui/ThresholdBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './search-answer.css';

function SearchAnswerDojoPageBody() {
  const game = useThresholdGame();
  const { state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">{countLabel(state.history.length, 'probe')}</DojoBadge>
          <DojoBadge tone="default">{countLabel(windowWidth(state), 'value')} left</DojoBadge>
        </>
      }
      board={<ThresholdBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function SearchAnswerDojoPage({
  gameId = THRESHOLD_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<ThresholdLevel> = {}) {
  return (
    <ThresholdGameProvider gameId={gameId} levels={levels}>
      <SearchAnswerDojoPageBody />
    </ThresholdGameProvider>
  );
}
