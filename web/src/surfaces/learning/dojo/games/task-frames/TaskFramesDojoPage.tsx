import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type FramesLevel } from './engine/frames';
import {
  FRAMES_GAME_ID,
  TaskFramesGameProvider,
  useTaskFramesGame,
} from './TaskFramesGameProvider';
import { FramesBoard } from './ui/FramesBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './task-frames.css';

function TaskFramesDojoPageBody() {
  const game = useTaskFramesGame();
  const { state, bars, phase, level, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            {phase === 'scan' ? `letter ${state.cursor + 1}/${bars.length}` : 'scan done'}
          </DojoBadge>
          <DojoBadge tone="default">n = {level.n}</DojoBadge>
        </>
      }
      board={<FramesBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function TaskFramesDojoPage({
  gameId = FRAMES_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<FramesLevel> = {}) {
  return (
    <TaskFramesGameProvider gameId={gameId} levels={levels}>
      <TaskFramesDojoPageBody />
    </TaskFramesGameProvider>
  );
}
