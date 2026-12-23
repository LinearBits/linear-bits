// Puzzle assembly.
export {
  MAX_PIECES,
  MIN_REASSEMBLE_PIECES,
  assembleDraft,
  capToMaxPieces,
  foldLeadingCloseBraces,
  isBraceOnlyPiece,
  isPreambleOnlyPiece,
  joinPieces,
  mergeBraceOnlyPieces,
  resolveCodePieces,
  splitCodeIntoPieces,
  stripPreamblePieces,
} from './codePieces';
export type { CodePiece } from './codePieces';
export { BLOCK_META, blockKind, pieceGlyph, pieceRoleMeta } from './codePieceRoles';
export type { BlockKind, BlockMeta } from './codePieceRoles';
export { balanceTrayColumns, dedentForDisplay, estimatePieceRows } from './trayLayout';
export type { TrayLayoutItem } from './trayLayout';

// Recall and source transforms.
export { linesWithoutTrailingBlanks, matchScore, normLine } from './codeDiff';
export {
  alignRecallLines,
  draftLineFor,
  firstUnmatchedRefAfter,
  focusRefLine,
  nextRefLineText,
  refLineFor,
} from './recallAlignment';
export type { RecallAlignment } from './recallAlignment';
export { strictRecallDraft } from './strictRecall';
