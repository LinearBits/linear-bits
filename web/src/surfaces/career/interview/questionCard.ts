import { encodeStroke } from '@/surfaces/career/interview/board/ideaSketchStrokes';
import {
  type SystemDesignElement,
  createSystemElement,
  MAX_LABEL_LENGTH,
} from '@/surfaces/career/interview/board/ideaSystemPrimitives';
import type { IdeaNotePreset } from '@/surfaces/career/interview/board/ideaBoardDocument';

export interface NativeQuestionCard {
  strokes: string[];
  sysElements: SystemDesignElement[];
  notePreset: IdeaNotePreset;
}

/**
 * Builds a native question card for placing onto boards or sketch nodes:
 * 1. Vector border stroke (outline around the prompt area)
 * 2. System design primitive (client monitor component displaying the prompt)
 * 3. Board note preset (first-class 'question' card with sky theme)
 */
export function buildNativeQuestionCard(
  text: string,
  at: { x: number; y: number },
  category?: string,
): NativeQuestionCard {
  const label = category ? `[${category}] ${text}` : text;
  const cardWidth = Math.min(360, Math.max(160, Math.round(label.length * 7.5)));
  const cardHeight = 65;

  const x0 = Math.max(0, Math.round(at.x));
  const y0 = Math.max(0, Math.round(at.y));
  const x1 = Math.round(x0 + cardWidth);
  const y1 = Math.round(y0 + cardHeight);

  // 1. Vector border stroke (crisp sky accent outline)
  const borderStroke = encodeStroke({
    color: '#0284c7',
    size: 2,
    mode: 'pen',
    points: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
      [x0, y0],
    ],
  });

  // 2. System design element (client type)
  const sysElement = createSystemElement('client', x0, y0, label.slice(0, MAX_LABEL_LENGTH));
  sysElement.width = cardWidth;
  sysElement.height = cardHeight;

  // 3. Board note preset
  const notePreset: IdeaNotePreset = {
    kind: 'question',
    title: category ? `Question · ${category}` : 'Interview question',
    body: text,
    color: 'sky',
  };

  return {
    strokes: borderStroke ? [borderStroke] : [],
    sysElements: [sysElement],
    notePreset,
  };
}
