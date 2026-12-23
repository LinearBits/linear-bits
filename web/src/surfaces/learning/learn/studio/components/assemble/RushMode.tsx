import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcwIcon, TimerIcon, TrophyIcon } from 'lucide-react';
import { Btn, Meter, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import {
  useCodeStudioContent,
  useCodeStudioPhase,
} from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import {
  assembleGameSeconds,
  createAssembleGameStats,
  type AssembleGameStats,
} from '@linearbits/code-puzzle/assemble/types';
import { formatSecs } from '@linearbits/code-puzzle/assemble/gameShared';
import { GameHud, HudChip } from '@linearbits/code-puzzle/assemble/gameUi';
import { maybeWriteRushBest, readRushBestSeconds } from '@/store/practice/assembleBest';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import { codeVariantIdentity } from '@/domain/learn/codeVariants';
import { AssembleCode, OrderBoard, SolvedBanner } from './shared';
import { useSharedTick } from '@/surfaces/career/interview/useSharedTick';

/**
 * Tiny leaf that owns the 100ms tick, so the dnd-kit `OrderBoard` — a
 * DndContext over N sortable rows, each re-dedenting its code — does not
 * re-render ten times a second just to advance a HUD chip. Same shape as
 * `TransportClockFace` in the interview console.
 */
function RushClockFace({
  startRef,
  done,
  finalSecs,
}: {
  startRef: { current: number };
  done: boolean;
  finalSecs: number;
}) {
  useSharedTick(250, !done);
  const now = Date.now();
  const secs = done ? finalSecs : Math.max(0, (now - startRef.current) / 1000);
  return (
    <HudChip tone={done ? 'good' : 'accent'}>
      <TimerIcon className="h-3 w-3" />
      {formatSecs(secs * 1000)}
    </HudChip>
  );
}

export function RushMode() {
  const { active, code, reference } = useCodeStudioContent();
  // Keyed by variant identity like the draft and phase: the list index shifts
  // when solutions are added or dropped, and would hand one language's best to another.
  const variantKey = code ? codeVariantIdentity(code, active) : `variant-${active}`;
  const { pieces } = useCodeStudioPhase();
  // Non-null by parent invariant: AssembleModes renders an EmptyState and
  // never mounts this mode while `pieces` is null.
  const resolved = pieces!;
  const byId = useMemo(() => new Map(resolved.map((p) => [p.id, p])), [resolved]);
  const correct = useMemo(() => resolved.map((p) => p.id), [resolved]);
  const correctSig = correct.join('|');
  const { item } = useCanvasStatic();
  const { canSave, needsSignIn, pending, planUnresolved, requireAccount } =
    usePersonalizationAccess({ source: 'assemble-rush' });
  const auth = useAuthOptional();
  const ownerId = auth?.userId ?? auth?.profile?.id ?? null;
  // Best times are kept per account in this browser, Free included; a guest
  // has no owner to file them under until signing in.
  const canSaveBest = canSave && ownerId !== null;

  const [runKey, setRunKey] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState(false);
  const [best, setBest] = useState<number | null>(() =>
    ownerId && canSaveBest ? readRushBestSeconds(ownerId, item.id, variantKey) : null,
  );
  const start = useRef(Date.now());

  // A variant switch keeps this mode mounted, so it restarts the run too: a
  // solved flag carried over would freeze the clock and never record the new
  // variant's time, and the best chip would keep quoting the old one.
  useEffect(() => {
    start.current = Date.now();
    setElapsed(0);
    setDone(false);
  }, [runKey, item.id, variantKey, correctSig]);

  useEffect(() => {
    setBest(ownerId && canSaveBest ? readRushBestSeconds(ownerId, item.id, variantKey) : null);
  }, [item.id, variantKey, canSaveBest, ownerId, correctSig]);

  const finish = (): AssembleGameStats | undefined => {
    if (done) return undefined;
    const stats = createAssembleGameStats(start.current);
    const secs = assembleGameSeconds(stats);
    setDone(true);
    setElapsed(secs);
    if (ownerId && canSaveBest) maybeWriteRushBest(ownerId, item.id, variantKey, secs);
    setBest((previous) => (previous === null || secs < previous ? secs : previous));
    return stats;
  };

  return (
    <div className="assemble-mode assemble-mode--rush flex min-h-0 flex-1 flex-col gap-2">
      <div className="shrink-0">
        <GameHud
          left={<RushClockFace startRef={start} done={done} finalSecs={elapsed} />}
          center={
            best !== null ? (
              <span className="inline-flex items-center gap-1.5">
                <HudChip>
                  <TrophyIcon className="h-3 w-3" />
                  best {formatSecs(best * 1000)}
                </HudChip>
                {!canSaveBest && needsSignIn && !pending && !planUnresolved ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="text-xs font-medium text-accent underline hover:opacity-85"
                    onClick={() => {
                      requireAccount();
                    }}
                  >
                    Sign in free to save
                  </button>
                ) : null}
              </span>
            ) : undefined
          }
          right={
            <Btn
              size="xs"
              variant="ghost"
              icon={<RotateCcwIcon className="h-3.5 w-3.5" />}
              onClick={() => setRunKey((k) => k + 1)}
            >
              Restart
            </Btn>
          }
        />
      </div>
      <OrderBoard
        key={`${runKey}:${correctSig}`}
        correctIds={correct}
        byId={byId}
        resetSig={`${reference.length}:${correctSig}:rush:${runKey}`}
        onSolved={finish}
        renderRow={(id) => <AssembleCode code={byId.get(id)!.code} />}
        footer={({ solved, correctCount, total }) =>
          solved ? (
            <SolvedBanner label={`Assembled in ${elapsed.toFixed(1)}s`} />
          ) : (
            <Meter value={correctCount} max={total} tone="accent" />
          )
        }
      />
    </div>
  );
}
