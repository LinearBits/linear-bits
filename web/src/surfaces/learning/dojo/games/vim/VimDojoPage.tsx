import { lazy, Suspense, useCallback, useMemo } from 'react';
import { useDojoShell } from '@/store/dojo/dojoShell';
import { DojoArena } from '@/surfaces/learning/dojo/ui/arena/DojoArena';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoNavLevel } from '@/surfaces/learning/dojo/ui/dojoNav';
import { DojoBadge, type DojoStars } from '@/surfaces/learning/dojo/ui/shared';
import { isLevelUnlocked, type VimProgress } from '@/store/vim/vimProgress';
import { formatKeyEvent } from '@/lib/utils/keyboard';
import { VIM_LEVELS, VIM_LEVEL_IDS, starsForMoves } from './engine/levels';
import { LevelCompleteCard } from './ui/LevelCompleteCard';
import { vimControls, vimLevelDetail } from './ui/vimArena';
import { VimGameProvider, useVimGame, useVimPlay } from './canvas/VimGameProvider';
import { useVimKeyboard } from './canvas/hooks/useVimKeyboard';
import './vim.css';

const VimDojoCanvas = lazy(() =>
  import('./canvas/VimDojoCanvas').then((module) => ({
    default: module.VimDojoCanvas,
  })),
);

const VIM_GAME_ID = 'vim';

function buildVimNavLevels(progress: VimProgress): DojoNavLevel[] {
  return VIM_LEVELS.map((level, index) => {
    const saved = progress.levels[level.id];
    const stars = (
      saved?.completed
        ? Math.max(
            saved.stars,
            saved.bestMoves != null ? starsForMoves(saved.bestMoves, level.parMoves) : 0,
          )
        : 0
    ) as DojoStars;
    return {
      id: level.id,
      title: level.title,
      index,
      unlocked: isLevelUnlocked(VIM_LEVEL_IDS, index, progress),
      completed: saved?.completed === true,
      stars,
      chapter: level.chapter,
    };
  });
}

function vimTotalStars(progress: VimProgress): number {
  return VIM_LEVELS.reduce((sum, level) => {
    const saved = progress.levels[level.id];
    if (!saved?.completed) return sum;
    return (
      sum +
      Math.max(
        saved.stars,
        saved.bestMoves != null ? starsForMoves(saved.bestMoves, level.parMoves) : 0,
      )
    );
  }, 0);
}

// One element for the page's lifetime, so a keystroke re-renders the arena
// around the flow canvas but never the canvas itself.
const vimBoard = (
  <Suspense
    fallback={
      <div
        className="absolute inset-0 grid place-items-center text-sm text-ink3"
        role="status"
        aria-live="polite"
      >
        Preparing Vim practice…
      </div>
    }
  >
    <VimDojoCanvas className="absolute inset-0" />
  </Suspense>
);

/**
 * A leaf, so the per-keystroke state the listener reads re-renders nothing
 * else; mounted beside the arena, not in the lazy canvas, so keys work before
 * the canvas chunk arrives.
 */
function VimKeyboardListener() {
  useVimKeyboard();
  return null;
}

function VimDojoBody() {
  const {
    level,
    levelId,
    progress,
    newKeys,
    complete,
    selectLevel,
    resetLevel,
    handleKey,
    recordKeyPress,
  } = useVimGame();
  const { moves, message, error, inputMachine, echo } = useVimPlay();
  const levels = useMemo(() => buildVimNavLevels(progress), [progress]);
  const totalStars = useMemo(() => vimTotalStars(progress), [progress]);
  const controls = useMemo(() => vimControls(level, inputMachine), [level, inputMachine]);
  const brief = useMemo(
    () => ({
      title: level.title,
      objective: level.objective,
      lesson: level.lesson,
      par: level.parMoves ?? 0,
    }),
    [level],
  );
  const restart = useCallback(() => resetLevel(), [resetLevel]);
  // A clicked cap goes straight to the engine (no window keydown the page's own
  // shortcuts would also read), so it lights the key HUD here, as a typed key does.
  const pressKey = useCallback(
    (key: string) => {
      recordKeyPress(formatKeyEvent(new KeyboardEvent('keydown', { key })));
      handleKey(key);
    },
    [handleKey, recordKeyPress],
  );

  return (
    <DojoArena
      gameId={VIM_GAME_ID}
      variant="canvas"
      levels={levels}
      activeLevelId={levelId}
      onSelectLevel={selectLevel}
      totalStars={totalStars}
      maxStars={VIM_LEVELS.length * 3}
      level={brief}
      detail={vimLevelDetail(newKeys)}
      actions={moves}
      complete={complete}
      status={
        <>
          <DojoBadge tone="muted">
            Chapter {level.chapterNum} · {level.chapter}
          </DojoBadge>
          {/* A count or an operator waiting for the rest of its motion. */}
          {inputMachine.countStr || inputMachine.pending ? (
            <DojoBadge tone="accent">{echo}</DojoBadge>
          ) : null}
        </>
      }
      board={vimBoard}
      message={<DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>}
      controls={controls}
      onKey={pressKey}
      onRestart={restart}
    >
      <LevelCompleteCard />
    </DojoArena>
  );
}

export function VimDojoPage() {
  const { density } = useDojoShell();

  return (
    <VimGameProvider>
      <div
        data-density={density}
        data-surface="vim-dojo"
        className="vim-dojo-page relative isolate flex h-full w-full flex-col overflow-clip"
        aria-label="Vim Dojo keyboard practice"
      >
        <VimKeyboardListener />
        <VimDojoBody />
      </div>
    </VimGameProvider>
  );
}
