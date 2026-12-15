import { countLabel } from '@/lib/utils/plural';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type TrailLevel } from './engine/trail';
import { TRAIL_GAME_ID, WordSearchGameProvider, useTrailGame } from './WordSearchGameProvider';
import { WordSearchBoard } from './ui/WordSearchBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';
import './word-search.css';

function WordSearchDojoPageBody() {
  const game = useTrailGame();
  const { level, state, message, error } = game;

  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={
        <>
          <DojoBadge tone="muted">
            {state.trail.length > 0
              ? `trail ${state.trail.length} deep`
              : state.done
                ? 'scan over'
                : 'between walks'}
          </DojoBadge>
          <DojoBadge tone="default">
            {level.mode === 'trie'
              ? `${state.found.length} of ${countLabel(level.words.length, 'word')} claimed`
              : `word ${level.words[0]}`}
          </DojoBadge>
        </>
      }
      board={<WordSearchBoard />}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function WordSearchDojoPage({
  gameId = TRAIL_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<TrailLevel> = {}) {
  return (
    <WordSearchGameProvider gameId={gameId} levels={levels}>
      <WordSearchDojoPageBody />
    </WordSearchGameProvider>
  );
}
