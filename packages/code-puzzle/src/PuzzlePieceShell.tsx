import { memo, type CSSProperties } from 'react';
import type { CodePiece } from './code/codePieces';
import { pieceRoleMeta } from './code/codePieceRoles';
import { dedentForDisplay } from './code/trayLayout';
import { cn } from '@linearbits/design/ui/cn';
import { HighlightedCode } from './codeRenderer';

export interface PuzzlePieceShellProps {
  piece: CodePiece;
  lang?: string;
  wrap?: boolean;
  mode?: 'tray' | 'placed' | 'ghost';
  className?: string;
}

/**
 * Puzzle-shaped shell around syntax-colored code for the reassemble drill.
 * Memoized because a mobile tray drag re-renders the pane on every pointer
 * sample while no piece's props change.
 */
export const PuzzlePieceShell = memo(function PuzzlePieceShell({
  piece,
  lang = 'go',
  wrap = false,
  mode = 'tray',
  className,
}: PuzzlePieceShellProps) {
  const meta = pieceRoleMeta(piece);
  const display = dedentForDisplay(piece.code);

  return (
    <div
      className={cn('blk', meta.shape, `puzzle-piece--${mode}`, className)}
      style={
        {
          '--blk-stroke': meta.stroke,
          '--blk-face': meta.bg,
        } as CSSProperties
      }
      data-piece-kind={meta.kind}
    >
      <div className="blk-face">
        <HighlightedCode code={display} lang={lang} wrap={wrap} gutter={false} />
      </div>
    </div>
  );
});
