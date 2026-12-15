import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type VaultLevel } from './engine/vault';
import { VAULT_GAME_ID, MemoDfsGameProvider, useVaultGame } from './MemoDfsGameProvider';
import { MemoDfsBoard } from './ui/MemoDfsBoard';
import { IntroCard, keyLegendFor } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './memo-dfs.css';

const MODE_LABEL = {
  topo: 'finish order',
  longest: '1 + max',
  clone: 'copy on entry',
  cycle: 'gray = loop',
  match: 'OR, short-circuit',
} as const;

function MemoDfsDojoPageBody() {
  const game = useVaultGame();
  const { level, state, message, error } = game;
  const black = state.colour.filter((colour) => colour === 2).length;
  return (
    <DojoGamePage
      game={game}
      controls={keyLegendFor(level.mode)}
      status={
        <>
          <DojoBadge tone="muted">{MODE_LABEL[level.mode]}</DojoBadge>
          <DojoBadge tone="default">
            stack {state.stack.length} · {black} of {level.nodes.length} black
          </DojoBadge>
        </>
      }
      board={<MemoDfsBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function MemoDfsDojoPage({
  gameId = VAULT_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<VaultLevel> = {}) {
  return (
    <MemoDfsGameProvider gameId={gameId} levels={levels}>
      <MemoDfsDojoPageBody />
    </MemoDfsGameProvider>
  );
}
