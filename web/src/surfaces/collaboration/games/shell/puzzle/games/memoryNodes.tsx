import type { NodeProps } from '@xyflow/react';
import { cn } from '@linearbits/shared/ui/cn';
import { PLAYER_COLORS } from '../gameCanvas';
import { CARD_H, CARD_W, type CardFlowNode } from './memoryLib';

function CardNode({ data }: NodeProps<CardFlowNode>) {
  return (
    <div
      style={{ width: CARD_W, height: CARD_H }}
      className={cn('gn-card', !data.matched && 'cursor-pointer')}
    >
      <div className={cn('gn-card-inner', (data.up || data.matched) && 'gn-card-flipped')}>
        <div className="gn-card-back rounded-2xl border border-edge bg-gradient-to-br from-accent/90 to-accent/50 shadow-theme-sm">
          <span className="text-3xl opacity-80">🐾</span>
        </div>
        <div
          className={cn(
            'gn-card-face rounded-2xl border bg-panel shadow-theme-sm',
            data.matched ? 'border-good/60 opacity-90' : 'border-edge',
          )}
        >
          <span className="text-5xl">{data.face}</span>
          {data.matched && data.owner !== undefined ? (
            <span
              className="absolute bottom-2 end-2 h-3 w-3 rounded-full"
              style={{ background: PLAYER_COLORS[data.owner] }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** The Memory Match canvas's node renderer: a flip card. */
export const memoryNodeTypes = { card: CardNode };
