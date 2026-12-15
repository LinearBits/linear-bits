import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type BracketLevel } from './engine/brackets';
import { BRACKETS_GAME_ID, BracketGameProvider, useBracketGame } from './BracketGameProvider';
import { BracketBoard } from './ui/BracketBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './brackets.css';

function BracketsDojoPageBody() {
  const game = useBracketGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            {state.next}/{level.tokens.length} scanned
          </DojoBadge>
          <DojoBadge tone="default">depth {state.stack.length}</DojoBadge>
        </>
      }
      board={<BracketBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function BracketsDojoPage({
  gameId = BRACKETS_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<BracketLevel> = {}) {
  return (
    <BracketGameProvider gameId={gameId} levels={levels}>
      <BracketsDojoPageBody />
    </BracketGameProvider>
  );
}
