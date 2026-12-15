import { Position } from '@xyflow/react';
import type { CSSProperties } from 'react';
import { HANDLE_DOT_CLASS } from '../ui/canvasTokens';

const OFFSET = 'var(--node-handle-offset, 10px)';

const PORT_STYLES: Record<Position, CSSProperties> = {
  [Position.Left]: Object.freeze({
    top: '50%',
    left: 0,
    transform: `translate(calc(-100% - ${OFFSET}), -50%)`,
  }),
  [Position.Right]: Object.freeze({
    top: '50%',
    right: 0,
    transform: `translate(calc(100% + ${OFFSET}), -50%)`,
  }),
  [Position.Top]: Object.freeze({
    top: 0,
    left: '50%',
    transform: `translate(-50%, calc(-100% - ${OFFSET}))`,
  }),
  [Position.Bottom]: Object.freeze({
    bottom: 0,
    left: '50%',
    transform: `translate(-50%, calc(100% + ${OFFSET}))`,
  }),
};

const EMPTY_STYLE: CSSProperties = Object.freeze({});

/** Symmetric port placement — dots sit just outside the node edge on any side. */
export function portHandleStyle(position: Position): CSSProperties {
  return PORT_STYLES[position] ?? EMPTY_STYLE;
}

export { HANDLE_DOT_CLASS as handleDotClass };
