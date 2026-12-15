import type { ComponentType } from 'react';
import type { MemorizeArrayCanvasId } from '@/store/learn/memorizeArrayState';
import type { MemorizeArrayCanvasesProps } from './MemorizeArrayCanvasShared';
import { AtlasCanvas } from './MemorizeArrayAtlasCanvas';
import { FlashcardsCanvas } from './MemorizeArrayFlashcardsCanvas';
import { StoryCanvas } from './MemorizeArrayStoryCanvas';
import { ForgeCanvas } from './MemorizeArrayForgeCanvas';
import { MnemonicsCanvas } from './MemorizeArrayMnemonicsCanvas';
import { ContrastsCanvas } from './MemorizeArrayContrastsCanvas';
import { RebuildCanvas } from './MemorizeArrayRebuildCanvas';
import { TeachBackCanvas } from './MemorizeArrayTeachBackCanvas';
import { ReviewCanvas } from './MemorizeArrayReviewCanvas';

const CANVASES: Record<MemorizeArrayCanvasId, ComponentType<MemorizeArrayCanvasesProps>> = {
  atlas: AtlasCanvas,
  flashcards: FlashcardsCanvas,
  story: StoryCanvas,
  forge: ForgeCanvas,
  mnemonics: MnemonicsCanvas,
  contrasts: ContrastsCanvas,
  rebuild: RebuildCanvas,
  'teach-back': TeachBackCanvas,
  review: ReviewCanvas,
};

export function MemorizeArrayCanvases(props: MemorizeArrayCanvasesProps) {
  const Canvas = CANVASES[props.canvas] ?? AtlasCanvas;
  return <Canvas {...props} />;
}
