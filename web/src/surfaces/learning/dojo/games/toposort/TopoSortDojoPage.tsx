import './toposort.css';
import { DojoGamePage } from '@/surfaces/learning/dojo/ui/DojoGamePage';
import { DojoMessage } from '@/surfaces/learning/dojo/ui/DojoStage';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { DojoBadge, DojoCallout, DojoKbd } from '@/surfaces/learning/dojo/ui/shared';
import { LEVELS, type TopoLevel } from './engine/graph';
import { TOPO_GAME_ID, TopoGameProvider, useTopoGame } from './TopoGameProvider';
import { CompleteCard } from './ui/CompleteCard';
import { GraphBoard } from './ui/GraphBoard';
import { IntroCard, topoLegend } from './ui/IntroCard';
import { MelodyStrip } from './ui/MelodyStrip';

function StatusChips() {
  const { level, levelIndex } = useTopoGame();
  return (
    <>
      <DojoBadge tone="accent">
        Level {levelIndex + 1} · {level.title}
      </DojoBadge>
    </>
  );
}

function StageMessage() {
  const { level, message, error, showHint, ready, stuck, complete } = useTopoGame();
  let text = message;
  let tone: 'good' | 'bad' | 'neutral' = error ? 'bad' : 'good';
  if (!text && showHint) {
    tone = 'neutral';
    text = ready.length
      ? `Ready now: ${ready.map((i) => level.nodes[i]!.key).join(', ')} — glowing notes have no prerequisites left.`
      : 'Nothing has in-degree 0 right now.';
  }
  const showStuck = level.cyclic && stuck && !complete;
  return (
    <div className="flex flex-col items-center gap-1.5">
      <DojoMessage tone={tone}>{text}</DojoMessage>
      {showStuck ? (
        <DojoCallout className="flex items-center gap-1.5 text-sm">
          Nothing is ready but notes remain… that&rsquo;s a cycle. Press{' '}
          <DojoKbd className="justify-center">c</DojoKbd>
        </DojoCallout>
      ) : null}
    </div>
  );
}

function TopoBody() {
  const game = useTopoGame();
  const { level } = game;

  return (
    <DojoGamePage
      game={game}
      controls={topoLegend(level)}
      status={<StatusChips />}
      board={
        <>
          <GraphBoard />
          <MelodyStrip />
        </>
      }
      message={<StageMessage />}
    >
      <IntroCard />
      <CompleteCard />
    </DojoGamePage>
  );
}

export function TopoSortDojoPage({
  gameId = TOPO_GAME_ID,
  levels = LEVELS,
}: DojoGameInstanceProps<TopoLevel> = {}) {
  return (
    <TopoGameProvider gameId={gameId} levels={levels}>
      <TopoBody />
    </TopoGameProvider>
  );
}
