import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type GlideLevel } from './engine/glide';
import { GLIDE_GAME_ID, GlideGameProvider, useGlideGame } from './GlideGameProvider';
import { GlideBoard } from './ui/GlideBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './deque.css';

function DequeDojoPageBody() {
  const game = useGlideGame();
  const { level, state, message, error } = game;
  const windows = level.values.length - level.width + 1;
  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">width {level.width}</DojoBadge>
          <DojoBadge tone="default">
            window {Math.min(state.answers.length + 1, windows)}/{windows}
          </DojoBadge>
          <DojoBadge tone="default">{countLabel(state.deque.length, 'candidate')}</DojoBadge>
        </>
      }
      board={<GlideBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function DequeDojoPage({
  gameId = GLIDE_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<GlideLevel> = {}) {
  return (
    <GlideGameProvider gameId={gameId} levels={levels}>
      <DequeDojoPageBody />
    </GlideGameProvider>
  );
}
