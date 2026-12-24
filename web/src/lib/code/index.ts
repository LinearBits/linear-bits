// Puzzle assembly.
export {
  MAX_PIECES,
  MIN_REASSEMBLE_PIECES,
  assembleDraft,
  capToMaxPieces,
  mergeBraceOnlyPieces,
  resolveCodePieces,
  stripPreamblePieces,
} from './codePieces';
export type { CodePiece } from './codePieces';
export { BLOCK_META, blockKind } from './codePieceRoles';
export { dedentForDisplay } from './trayLayout';

// Recall and source transforms.
export { matchScore, normLine } from './codeDiff';
export {
  alignRecallLines,
  draftLineFor,
  focusRefLine,
  nextRefLineText,
  refLineFor,
} from './recallAlignment';
export type { RecallAlignment } from './recallAlignment';
export { strictRecallDraft } from './strictRecall';
