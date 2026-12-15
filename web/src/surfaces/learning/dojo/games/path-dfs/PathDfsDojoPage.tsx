import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type DelveLevel } from './engine/delve';
import { DELVE_GAME_ID, PathDfsGameProvider, usePathDfsGame } from './PathDfsGameProvider';
import { PathDfsBoard } from './ui/PathDfsBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './path-dfs.css';

const MODE_LABEL = { paths: 'all paths', first: 'first path', leaves: 'root to leaf' } as const;

function PathDfsDojoPageBody() {
  const game = usePathDfsGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">{MODE_LABEL[level.mode]}</DojoBadge>
          <DojoBadge tone="default">path {state.stack.length} deep</DojoBadge>
          <DojoBadge tone="default">{countLabel(state.ledger.length, 'path')} recorded</DojoBadge>
        </>
      }
      board={<PathDfsBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function PathDfsDojoPage({
  gameId = DELVE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<DelveLevel> = {}) {
  return (
    <PathDfsGameProvider gameId={gameId} levels={levels}>
      <PathDfsDojoPageBody />
    </PathDfsGameProvider>
  );
}
