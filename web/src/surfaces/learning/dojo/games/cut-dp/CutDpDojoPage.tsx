import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type SeamLevel } from './engine/seam';
import { SEAM_GAME_ID, CutDpGameProvider, useCutDpGame } from './CutDpGameProvider';
import { CutDpBoard } from './ui/CutDpBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './cut-dp.css';

function CutDpDojoPageBody() {
  const game = useCutDpGame();
  const { level, state, explored, message, error, complete } = game;
  const sealed = state.dp.filter((value) => value !== null).length - 1;
  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="default">
            {complete
              ? 'table sealed'
              : `dp[${state.cursor}] · ${countLabel(explored.length, 'cut')} priced`}
          </DojoBadge>
          <DojoBadge tone="default">
            {sealed} of {level.items.length} sealed
          </DojoBadge>
        </>
      }
      board={<CutDpBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function CutDpDojoPage({
  gameId = SEAM_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<SeamLevel> = {}) {
  return (
    <CutDpGameProvider gameId={gameId} levels={levels}>
      <CutDpDojoPageBody />
    </CutDpGameProvider>
  );
}
