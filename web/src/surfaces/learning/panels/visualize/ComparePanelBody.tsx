import { useMemo, useState } from 'react';
import { Columns2Icon } from 'lucide-react';
import type { Frame, ProblemPlugin } from '@/core/types';
import { usePlayer } from '@/core/usePlayer';
import { ErrorBoundary } from '../../../../shell/ErrorBoundary';
import { FlipFrame } from '@/components/shared/FlipFrame';
import { recordPluginFrames } from '@/lib/canvas/pluginRecordCache';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { cn } from '@/lib/utils/cn';
import {
  useCanvasStatic,
  ControlsAccordion,
  EmptyState,
  VizFitBox,
  nodeText,
} from '@/surfaces/collaboration/canvas';
/** A recorder that throws for one input shows "No frames" on that lane, not a crashed panel. */
function recordFramesOrEmpty(
  plugin: ProblemPlugin<any, any>,
  input: unknown,
  runtime: AppRuntime,
): Frame<any>[] {
  try {
    const frames = recordPluginFrames(plugin, input, runtime);
    return Array.isArray(frames) ? frames : [];
  } catch {
    return [];
  }
}

/**
 * Side-by-side boards for the same plugin with two different inputs. One player
 * drives both, so scrubbing steps A and B together and short recordings hold
 * their last frame while the longer side keeps going.
 */
export function ComparePanelBody() {
  const runtime = useAppRuntime();
  const { plugin, selectedNode, setSelectedNode } = useCanvasStatic();
  const inputs = plugin.inputs;

  const [leftInputId, setLeftInputId] = useState(() => inputs[0]?.id ?? '');
  const [rightInputId, setRightInputId] = useState(() => inputs[1]?.id ?? inputs[0]?.id ?? '');

  const leftInput = inputs.find((i) => i.id === leftInputId) ?? inputs[0];
  const rightInput = inputs.find((i) => i.id === rightInputId) ?? inputs[1] ?? inputs[0];

  const leftFrames = useMemo(
    () => (leftInput ? recordFramesOrEmpty(plugin, leftInput.value, runtime) : []),
    [plugin, leftInput, runtime],
  );
  const rightFrames = useMemo(
    () => (rightInput ? recordFramesOrEmpty(plugin, rightInput.value, runtime) : []),
    [plugin, rightInput, runtime],
  );

  const total = Math.max(leftFrames.length, rightFrames.length, 1);
  // Swapping either side's input usually leaves `total` unchanged, so the frame
  // count alone cannot tell the player the timeline is a different one — the
  // scrubber position and breakpoints would carry over from the old comparison.
  const sequenceKey = useMemo(() => [leftFrames, rightFrames], [leftFrames, rightFrames]);
  const player = usePlayer(total, sequenceKey);
  const scrubMax = Math.max(total - 1, 0);

  if (inputs.length < 1 || !leftInput) {
    return (
      <EmptyState
        icon={<Columns2Icon className="h-5 w-5" />}
        title="No inputs"
        hint="This plugin has no recorded inputs to compare."
      />
    );
  }

  const View = plugin.View;
  const leftFrame =
    leftFrames[Math.min(player.index, Math.max(leftFrames.length - 1, 0))] ?? leftFrames[0];
  const rightFrame =
    rightFrames[Math.min(player.index, Math.max(rightFrames.length - 1, 0))] ?? rightFrames[0];

  const selectClass = cn(
    'nodrag max-w-[140px] truncate rounded border border-edge bg-panel2 px-1.5 py-0.5 text-ink outline-none focus:border-accent',
    nodeText.xs,
  );

  return (
    <div className="compare-panel flex min-h-0 flex-col gap-2">
      <ControlsAccordion title="Dual compare" className="border-t-0">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-ink3">
            <span className={nodeText.xs}>A</span>
            <select
              className={selectClass}
              value={leftInput.id}
              onChange={(e) => setLeftInputId(e.target.value)}
              aria-label="Left input"
            >
              {inputs.map((inp) => (
                <option key={inp.id} value={inp.id}>
                  {inp.label || inp.id}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1 text-ink3">
            <span className={nodeText.xs}>B</span>
            <select
              className={selectClass}
              value={rightInput?.id ?? ''}
              onChange={(e) => setRightInputId(e.target.value)}
              aria-label="Right input"
            >
              {inputs.map((inp) => (
                <option key={inp.id} value={inp.id}>
                  {inp.label || inp.id}
                </option>
              ))}
            </select>
          </label>
          <span className={cn('ml-auto font-mono text-ink3', nodeText.xs)}>
            {player.index + 1}/{total}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={scrubMax}
          value={player.index}
          onChange={(e) => player.goTo(Number(e.target.value))}
          disabled={scrubMax === 0}
          className="nodrag mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-panel2 accent-[var(--accent)] disabled:opacity-35"
          aria-label="Synced compare scrubber"
        />
      </ControlsAccordion>

      <div className="compare-panel__lanes grid min-h-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
        {[
          {
            key: 'a',
            label: leftInput.label || leftInput.id,
            frame: leftFrame,
            previousFrame:
              Math.min(player.index, Math.max(leftFrames.length - 1, 0)) > 0
                ? (leftFrames[Math.min(player.index, leftFrames.length - 1) - 1] ?? null)
                : null,
            inputId: leftInput.id,
          },
          {
            key: 'b',
            label: rightInput?.label || rightInput?.id || 'B',
            frame: rightFrame,
            previousFrame:
              Math.min(player.index, Math.max(rightFrames.length - 1, 0)) > 0
                ? (rightFrames[Math.min(player.index, rightFrames.length - 1) - 1] ?? null)
                : null,
            inputId: rightInput?.id ?? 'b',
          },
        ].map((lane) => (
          <div
            key={lane.key}
            className="compare-lane flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[calc(var(--radius)-2px)] border border-edge/60 bg-panel2/30"
          >
            <div
              className={cn(
                'shrink-0 truncate border-b border-edge/50 px-2 py-1 font-medium text-ink2',
                nodeText.xs,
              )}
            >
              {lane.label}
            </div>
            <div className="min-h-0 flex-1 p-1">
              {lane.frame ? (
                <VizFitBox remeasureKey={`${lane.inputId}-${player.index}`}>
                  <FlipFrame
                    frameKey={player.index}
                    resetKey={`${plugin.meta.id}:${lane.inputId}`}
                    transition={plugin.meta.transition === 'instant' ? 'instant' : 'flip'}
                  >
                    <ErrorBoundary
                      resetKey={`${plugin.meta.id}:${lane.inputId}`}
                      label={`compare-${lane.key}`}
                    >
                      <View
                        frame={lane.frame}
                        previousFrame={lane.previousFrame}
                        onSelectNode={setSelectedNode}
                        selectedNode={selectedNode}
                      />
                    </ErrorBoundary>
                  </FlipFrame>
                </VizFitBox>
              ) : (
                <p className={cn('p-2 text-ink3', nodeText.xs)}>No frames</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
