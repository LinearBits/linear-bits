import { useMemo } from 'react';
import { buildFrameContextValue, type CanvasStatic } from '@/lib/canvas';
import type { Frame } from '../../../core/types';
import type { Player } from '../../../core/usePlayer';

/**
 * Values for the split canvas contexts: `static` only changes with the
 * problem/input/selection, `frame` changes every playback step — so panels
 * re-render only for what they read.
 */
export function useCanvasStageContextValues(
  {
    plugin,
    item,
    inputId,
    setInputId,
    customInput,
    setCustomInput,
    selectedPatternLessonId,
    inputFrameCounts,
    selectedNode,
    setSelectedNode,
  }: Required<CanvasStatic>,
  displayFrames: Frame<any>[],
  player: Player,
) {
  const staticValue = useMemo(
    () => ({
      plugin,
      item,
      inputId,
      setInputId,
      customInput,
      setCustomInput,
      selectedPatternLessonId,
      inputFrameCounts,
      selectedNode,
      setSelectedNode,
    }),
    [
      plugin,
      item,
      inputId,
      setInputId,
      customInput,
      setCustomInput,
      selectedPatternLessonId,
      inputFrameCounts,
      selectedNode,
      setSelectedNode,
    ],
  );
  const frame = displayFrames[player.index] ?? displayFrames[0];
  const frameValue = useMemo(
    () => buildFrameContextValue(displayFrames, player, frame),
    [displayFrames, player, frame],
  );
  return { staticValue, frameValue };
}
