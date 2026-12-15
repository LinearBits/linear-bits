import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type FoldLevel } from './engine/fold';
import { FOLD_GAME_ID, PostorderFoldGameProvider, useFoldGame } from './PostorderFoldGameProvider';
import { PostorderFoldBoard } from './ui/PostorderFoldBoard';
import { IntroCard, keyLegendFor } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './postorder-fold.css';

function PostorderFoldDojoPageBody() {
  const game = useFoldGame();
  const { level, message, error, returnedCount } = game;

  return (
    <DojoGamePage
      game={game}
      controls={keyLegendFor(level)}
      status={
        <>
          <DojoBadge tone="default">
            {returnedCount}/{level.nodes.length} returned
          </DojoBadge>
        </>
      }
      board={<PostorderFoldBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function PostorderFoldDojoPage({
  gameId = FOLD_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<FoldLevel> = {}) {
  return (
    <PostorderFoldGameProvider gameId={gameId} levels={levels}>
      <PostorderFoldDojoPageBody />
    </PostorderFoldGameProvider>
  );
}
