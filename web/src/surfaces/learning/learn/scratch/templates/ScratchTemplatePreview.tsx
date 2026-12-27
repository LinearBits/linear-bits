import { useMemo } from 'react';
import { TemplateExcerpt } from '@linearbits/shared/templates/ui';
import {
  scratchBoard,
  scratchNoteText,
  type ScratchPadTemplate,
  type ScratchTemplatePayload,
} from './scratchTemplateModel';

const BOARD_WIDTH = 1000;
const BOARD_HEIGHT = 640;
const CODE_LINES = 5;

/** The shapes and lines of a board, small, in the page's own colors. */
function BoardPreview({ payload }: { readonly payload: ScratchTemplatePayload }) {
  const board = useMemo(() => scratchBoard(payload), [payload]);
  const shapes = board?.sysElements ?? [];
  const strokes = board?.strokes ?? [];
  if (shapes.length === 0 && strokes.length === 0) {
    return <p className="m-0 text-[12px] text-ink3">An empty board.</p>;
  }
  const height = Math.max(BOARD_HEIGHT, ...shapes.map((item) => item.y + item.height + 20));
  return (
    <svg
      viewBox={`0 0 ${BOARD_WIDTH} ${height}`}
      aria-hidden="true"
      className="block h-24 w-full rounded-md border border-edge bg-panel2/50"
    >
      {shapes.map((item) => (
        <rect
          key={item.id}
          x={item.x}
          y={item.y}
          width={item.width}
          height={item.height}
          rx={10}
          strokeWidth={5}
          className={
            item.type === 'zone-box' ? 'fill-panel stroke-edge' : 'fill-accent/15 stroke-accent/60'
          }
        />
      ))}
      {strokes.map((stroke, index) => (
        <polyline
          key={index}
          points={stroke.split('|')[2] ?? ''}
          fill="none"
          strokeWidth={6}
          strokeLinejoin="round"
          className="stroke-ink3"
        />
      ))}
    </svg>
  );
}

export function ScratchTemplatePreview({ template }: { readonly template: ScratchPadTemplate }) {
  const { payload } = template;
  if (payload.type === 'whiteboard') return <BoardPreview payload={payload} />;
  if (payload.type === 'code') {
    const lines = (payload.content ?? '').split('\n').filter((line) => line.trim());
    return (
      <pre
        aria-hidden="true"
        className="m-0 max-h-24 overflow-hidden rounded-md border border-edge bg-panel2/50 p-2 font-mono text-[12px] leading-snug text-ink3"
      >
        {lines.slice(0, CODE_LINES).join('\n')}
      </pre>
    );
  }
  return (
    <TemplateExcerpt payload={scratchNoteText(payload).replace(/^(#{1,3}|>|- \[ \]|-)\s+/gm, '')} />
  );
}
