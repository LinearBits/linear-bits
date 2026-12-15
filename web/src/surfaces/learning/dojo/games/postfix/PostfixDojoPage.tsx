import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type PostfixLevel } from './engine/postfix';
import { POSTFIX_GAME_ID, PostfixGameProvider, usePostfixGame } from './PostfixGameProvider';
import { PostfixBoard } from './ui/PostfixBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './postfix.css';

const MODE_LABEL = {
  evaluate: 'evaluate',
  tree: 'build tree',
  prefix: 'prefix → postfix',
} as const;

function PostfixDojoPageBody() {
  const game = usePostfixGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">{MODE_LABEL[level.mode]}</DojoBadge>
          <DojoBadge tone="default">
            {countLabel(state.scanned, 'token')} of {level.tokens.length} scanned
          </DojoBadge>
        </>
      }
      board={<PostfixBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function PostfixDojoPage({
  gameId = POSTFIX_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<PostfixLevel> = {}) {
  return (
    <PostfixGameProvider gameId={gameId} levels={levels}>
      <PostfixDojoPageBody />
    </PostfixGameProvider>
  );
}
