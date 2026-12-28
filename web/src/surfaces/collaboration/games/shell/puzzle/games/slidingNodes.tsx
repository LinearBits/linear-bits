import type { Node, NodeProps } from '@xyflow/react';
import { cn } from '@linearbits/shared/ui/cn';
import { CatArt, IMG_H, IMG_W } from '../catArt';
import type { TileFlowNode } from './slidingLib';

function TileNode({ data }: NodeProps<TileFlowNode>) {
  const { tile, rows, cols, art, showNumber } = data;
  const tileW = IMG_W / cols;
  const tileH = IMG_H / rows;
  const row = Math.floor(tile / cols);
  const col = tile % cols;
  const clip = `slide-${rows}x${cols}-${tile}`;
  return (
    <div
      key={data.fxKey ?? 0}
      style={{ width: tileW, height: tileH }}
      className={cn(
        'cursor-pointer overflow-hidden rounded-lg border border-white/40 shadow-theme-sm',
        data.reveal && 'gn-fadein',
        data.fx === 'miss' && 'jigsaw-fx-miss',
      )}
    >
      <svg width={tileW} height={tileH} viewBox={`${col * tileW} ${row * tileH} ${tileW} ${tileH}`}>
        <defs>
          <clipPath id={clip}>
            <rect x={col * tileW} y={row * tileH} width={tileW} height={tileH} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clip})`}>
          {art === 'cat' ? (
            <CatArt uid={`-slide-${rows}x${cols}-${tile}`} />
          ) : (
            <image href={art} width={IMG_W} height={IMG_H} preserveAspectRatio="xMidYMid slice" />
          )}
        </g>
      </svg>
      {showNumber && !data.reveal ? (
        <span className="absolute start-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/45 text-[length:var(--fs-2xs)] font-semibold text-white">
          {tile + 1}
        </span>
      ) : null}
    </div>
  );
}

function FrameNode({ data }: NodeProps<Node<{ w: number; h: number }, 'frame'>>) {
  return (
    <div
      style={{ width: data.w, height: data.h }}
      className="rounded-xl border border-edge bg-panel2/60"
    />
  );
}

/** The Photo Slide canvas's node renderers: picture tiles and the board frame. */
export const slideNodeTypes = { tile: TileNode, frame: FrameNode };
