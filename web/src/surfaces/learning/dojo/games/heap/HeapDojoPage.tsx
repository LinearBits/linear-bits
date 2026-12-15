import './heap.css';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { LEVELS, type HeapLevel } from './engine/heap';
import { HEAP_GAME_ID, HeapGameProvider, useHeapGame } from './HeapGameProvider';
import { HeapBoard, OpQueue } from './ui/HeapBoard';
import { IntroCard, KEY_LEGEND } from './ui/IntroCard';
import { CompleteCard } from './ui/CompleteCard';

function StageMessage() {
  const { state, message, error } = useHeapGame();
  const { phase } = state;
  const hint =
    phase.kind === 'siftUp'
      ? `sifting UP from slot ${phase.index} — parent lives at ⌊(i−1)/2⌋`
      : phase.kind === 'siftDown'
        ? `sifting DOWN from slot ${phase.index} — children live at 2i+1 and 2i+2`
        : 'the invariant holds everywhere';
  return (
    <div className="flex flex-col items-center gap-0.5">
      <DojoMessage tone={error ? 'bad' : 'neutral'}>{message}</DojoMessage>
      <p className="text-center text-[length:var(--fs-2xs)] text-ink3" aria-hidden>
        {hint}
      </p>
    </div>
  );
}

function HeapDojoPageBody() {
  const game = useHeapGame();
  return (
    <DojoGamePage
      game={game}
      controls={KEY_LEGEND}
      status={<OpQueue />}
      board={<HeapBoard />}
      message={<StageMessage />}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function HeapDojoPage({
  gameId = HEAP_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<HeapLevel> = {}) {
  return (
    <HeapGameProvider gameId={gameId} levels={levels}>
      <HeapDojoPageBody />
    </HeapGameProvider>
  );
}
