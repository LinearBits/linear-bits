import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { LEVELS, type SkylineLevel } from './engine/skyline';
import { MONO_STACK_GAME_ID, SkylineGameProvider, useSkylineGame } from './SkylineGameProvider';
import { SkylineBoard } from './ui/SkylineBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './mono-stack.css';

function MonoStackDojoPageBody() {
  const game = useSkylineGame();
  const { message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={null}
      board={<SkylineBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function MonoStackDojoPage({
  gameId = MONO_STACK_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<SkylineLevel> = {}) {
  return (
    <SkylineGameProvider gameId={gameId} levels={levels}>
      <MonoStackDojoPageBody />
    </SkylineGameProvider>
  );
}
