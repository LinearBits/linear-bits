import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type GroveLevel } from './engine/grove';
import { GROVE_GAME_ID, GroveGameProvider, useGroveGame } from './GroveGameProvider';
import { GroveBoard } from './ui/GroveBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './trie.css';
import { countLabel } from '@/lib/utils/plural';

function TrieDojoPageBody() {
  const game = useGroveGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            op {Math.min(state.opAt + 1, level.ops.length)}/{level.ops.length}
          </DojoBadge>
          <DojoBadge tone="default">{countLabel(state.nodes.length - 1, 'node')}</DojoBadge>
        </>
      }
      board={<GroveBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function TrieDojoPage({
  gameId = GROVE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<GroveLevel> = {}) {
  return (
    <GroveGameProvider gameId={gameId} levels={levels}>
      <TrieDojoPageBody />
    </GroveGameProvider>
  );
}
