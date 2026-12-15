import './greedy-intervals.css';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type ScheduleLevel } from './engine/schedule';
import { SCHEDULE_GAME_ID, ScheduleGameProvider, useScheduleGame } from './ScheduleGameProvider';
import { ScheduleBoard } from './ui/ScheduleBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';

function GreedyIntervalsDojoPageBody() {
  const game = useScheduleGame();
  const { booked, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone={booked.length > 0 ? 'good' : 'muted'}>{booked.length} booked</DojoBadge>
        </>
      }
      board={<ScheduleBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function GreedyIntervalsDojoPage({
  gameId = SCHEDULE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<ScheduleLevel> = {}) {
  return (
    <ScheduleGameProvider gameId={gameId} levels={levels}>
      <GreedyIntervalsDojoPageBody />
    </ScheduleGameProvider>
  );
}
