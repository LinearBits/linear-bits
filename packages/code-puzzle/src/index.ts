export {
  BLOCK_META,
  MAX_PIECES,
  MIN_REASSEMBLE_PIECES,
  alignRecallLines,
  assembleDraft,
  balanceTrayColumns,
  blockKind,
  capToMaxPieces,
  dedentForDisplay,
  draftLineFor,
  estimatePieceRows,
  firstUnmatchedRefAfter,
  focusRefLine,
  foldLeadingCloseBraces,
  isBraceOnlyPiece,
  isPreambleOnlyPiece,
  joinPieces,
  linesWithoutTrailingBlanks,
  matchScore,
  mergeBraceOnlyPieces,
  nextRefLineText,
  normLine,
  pieceGlyph,
  pieceRoleMeta,
  refLineFor,
  resolveCodePieces,
  splitCodeIntoPieces,
  strictRecallDraft,
  stripPreamblePieces,
} from './code/index';
export type {
  BlockKind,
  BlockMeta,
  CodePiece,
  RecallAlignment,
  TrayLayoutItem,
} from './code/index';
export { ReassemblePane } from './ReassemblePane';
export { CodeBlueprintPanel } from './CodeBlueprintPanel';
export { CodeBlueprintOverlay } from './CodeBlueprintOverlay';
export { CodePieceOverview } from './CodePieceOverview';
export { PuzzlePieceShell } from './PuzzlePieceShell';
export { DraggableTrayPiece } from './DraggableTrayPiece';
export { AssembledDropZone } from './AssembledDropZone';
export { usePuzzleFit } from './hooks/puzzleFitScale';
export { ConfettiBurst, GameHud, HudChip } from './assemble/gameUi';
export {
  HighlightedCode,
  setCodePuzzleHighlighter,
  type HighlightedCodeProps,
} from './codeRenderer';
export { formatSecs } from './assemble/gameShared';
