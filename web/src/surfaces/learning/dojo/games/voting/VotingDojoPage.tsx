import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type BallotLevel } from './engine/ballot';
import { BALLOT_GAME_ID, BallotGameProvider, useBallotGame } from './BallotGameProvider';
import { BallotBoard } from './ui/BallotBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './voting.css';

function VotingDojoPageBody() {
  const game = useBallotGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            ballot {Math.min(state.index + 1, level.stream.length)}/{level.stream.length}
          </DojoBadge>
          <DojoBadge tone="default">dial {state.counter}</DojoBadge>
        </>
      }
      board={<BallotBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function VotingDojoPage({
  gameId = BALLOT_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<BallotLevel> = {}) {
  return (
    <BallotGameProvider gameId={gameId} levels={levels}>
      <VotingDojoPageBody />
    </BallotGameProvider>
  );
}
