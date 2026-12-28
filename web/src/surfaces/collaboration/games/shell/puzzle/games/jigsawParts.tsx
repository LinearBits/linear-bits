import { useMemo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { PartyPopperIcon, ShuffleIcon, Wand2Icon } from 'lucide-react';
import { formatPercent } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../../locale';
import { CatArt, IMG_H, IMG_W, makeGeometry, piecePath } from '../catArt';
import { TOOL_BTN, WIN_BTN, WinCard } from '../gameCanvas';
import { formatTime } from '../lib';
import type { PieceFlowNode } from './jigsawLib';

function PieceNode({ data }: NodeProps<PieceFlowNode>) {
  const { row, col, rows, cols, art } = data;
  const g = useMemo(() => makeGeometry(rows, cols), [rows, cols]);
  const outline = useMemo(() => piecePath(row, col, g), [row, col, g]);
  const clip = `jig-${rows}x${cols}-${row}-${col}`;
  return (
    <div
      key={data.fxKey ?? 0}
      style={{ width: g.pieceW, height: g.pieceH }}
      className={cn(
        'cursor-grab active:cursor-grabbing [filter:drop-shadow(0_2px_5px_rgba(0,0,0,0.35))]',
        data.fx === 'snap' && 'jigsaw-fx-snap',
        data.fx === 'miss' && 'jigsaw-fx-miss',
      )}
    >
      <svg
        width={g.pieceW}
        height={g.pieceH}
        viewBox={`${col * g.cellW - g.pad} ${row * g.cellH - g.pad} ${g.pieceW} ${g.pieceH}`}
      >
        <defs>
          <clipPath id={clip}>
            <path d={outline} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clip})`}>
          {art === 'cat' ? (
            <CatArt uid={`-${rows}x${cols}-${row}-${col}`} />
          ) : (
            <image href={art} width={IMG_W} height={IMG_H} preserveAspectRatio="xMidYMid slice" />
          )}
        </g>
        <path d={outline} fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="1.5" />
      </svg>
    </div>
  );
}

/** The Cat Jigsaw canvas's node renderer: one cut piece of the picture. */
export const jigsawNodeTypes = { piece: PieceNode };

/** The toolbar's live status: how assembled the picture is, the clock and the moves. */
export function JigsawProgress({
  percent,
  pieces,
  elapsed,
  moves,
}: {
  percent: number;
  pieces: number;
  elapsed: number;
  moves: number;
}) {
  const t = useArcadeStrings().puzzle;
  return (
    <>
      <div className="flex items-center gap-2">
        <div aria-hidden="true" className="h-2 w-32 overflow-hidden rounded-full bg-panel2 sm:w-40">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
        <span className="text-xs font-semibold tabular-nums text-ink">
          {formatPercent(percent, 0)}
        </span>
      </div>
      <span className="text-xs tabular-nums text-ink3">
        {t.pieces(pieces)} · {formatTime(elapsed)} · {t.moves(moves)}
      </span>
    </>
  );
}

/** The finished-puzzle card: the time and moves, or a note that the solve was automatic. */
export function JigsawWinCard({
  autoSolved,
  pieces,
  elapsed,
  moves,
  newBest,
  onPlayAgain,
  onChangePicture,
}: {
  autoSolved: boolean;
  pieces: number;
  elapsed: number;
  moves: number;
  newBest: boolean;
  onPlayAgain: () => void;
  onChangePicture: () => void;
}) {
  const t = useArcadeStrings().puzzle;
  return (
    <WinCard
      icon={autoSolved ? <Wand2Icon /> : <PartyPopperIcon />}
      title={autoSolved ? t.jigsawAutoSolved : t.jigsawDone}
      subtitle={
        autoSolved
          ? t.allPiecesPlaced(pieces)
          : `${t.pieces(pieces)} · ${formatTime(elapsed)} · ${t.moves(moves)}`
      }
      badge={newBest && !autoSolved ? t.newBestTime : undefined}
    >
      <button tabIndex={0} type="button" onClick={onPlayAgain} className={WIN_BTN}>
        <ShuffleIcon className="h-4 w-4" />
        {t.playAgain}
      </button>
      <button tabIndex={0} type="button" onClick={onChangePicture} className={TOOL_BTN}>
        {t.newPicture}
      </button>
    </WinCard>
  );
}
