import {
  BracesIcon,
  CodeIcon,
  CornerDownLeftIcon,
  GitBranchIcon,
  RepeatIcon,
  type LucideIcon,
} from 'lucide-react';
import type { CodePiece } from './codePieces';

export type BlockKind = 'def' | 'loop' | 'branch' | 'return' | 'close' | 'stmt';

export interface BlockMeta {
  label: string;
  shape: string;
  icon: LucideIcon;
  glyph: string;
  bg: string;
  stroke: string;
  text: string;
}

/** Role colors come from --blk-* theme tokens so Assemble stays readable
 *  (opaque faces + distinct hues) without neon green wash. */
export const BLOCK_META: Record<BlockKind, BlockMeta> = {
  def: {
    label: 'signature',
    shape: 'blk--start',
    icon: BracesIcon,
    glyph: 'ƒ',
    bg: 'var(--blk-def-bg)',
    stroke: 'var(--blk-def-stroke)',
    text: 'var(--blk-def-text)',
  },
  loop: {
    label: 'loop',
    shape: 'blk--tab',
    icon: RepeatIcon,
    glyph: '↻',
    bg: 'var(--blk-loop-bg)',
    stroke: 'var(--blk-loop-stroke)',
    text: 'var(--blk-loop-text)',
  },
  branch: {
    label: 'branch',
    shape: 'blk--branch',
    icon: GitBranchIcon,
    glyph: '?',
    bg: 'var(--blk-branch-bg)',
    stroke: 'var(--blk-branch-stroke)',
    text: 'var(--blk-branch-text)',
  },
  return: {
    label: 'return',
    shape: 'blk--return',
    icon: CornerDownLeftIcon,
    glyph: '↩',
    bg: 'var(--blk-return-bg)',
    stroke: 'var(--blk-return-stroke)',
    text: 'var(--blk-return-text)',
  },
  close: {
    label: 'block end',
    shape: 'blk--tab',
    icon: BracesIcon,
    glyph: '}',
    bg: 'var(--blk-close-bg)',
    stroke: 'var(--blk-close-stroke)',
    text: 'var(--blk-close-text)',
  },
  stmt: {
    label: 'statement',
    shape: 'blk--tab',
    icon: CodeIcon,
    glyph: '·',
    bg: 'var(--blk-stmt-bg)',
    stroke: 'var(--blk-stmt-stroke)',
    text: 'var(--blk-stmt-text)',
  },
};

/** Categorise a piece by its role AND its first real line of code (roles are often
 *  curated free-text, so the code is the more reliable signal). */
export function blockKind(piece: CodePiece): BlockKind {
  const role = piece.role.toLowerCase();
  const f = (piece.code.split('\n').find((l) => l.trim()) ?? '').trim().toLowerCase();
  if (/\b(signature|function|method)\b/.test(role) || /^(func|function|def|pub\s+fn|fn)\b/.test(f))
    return 'def';
  if (/\bloop\b/.test(role) || /^(for|while)\b/.test(f)) return 'loop';
  if (/\breturn\b/.test(role) || /^(return|yield)\b/.test(f)) return 'return';
  if (/\b(condition|branch|else-if)\b/.test(role) || /^(if|else|elif|switch|case|match)\b/.test(f))
    return 'branch';
  if (
    /\bclose\b/.test(role) ||
    /^[})]/.test(f) ||
    /^(import|package)\b/.test(f) ||
    f.startsWith('//')
  )
    return 'close';
  return 'stmt';
}

export function pieceRoleMeta(piece: CodePiece): BlockMeta & { kind: BlockKind } {
  const kind = blockKind(piece);
  return { kind, ...BLOCK_META[kind] };
}

/** Large punctuation glyph for blueprint aside — prefers the piece's leading character when iconic. */
export function pieceGlyph(piece: CodePiece, kind: BlockKind): string {
  const line = (piece.code.split('\n').find((l) => l.trim()) ?? '').trim();
  const ch = line[0];
  if (ch && '{}[])"\''.includes(ch)) return ch;
  if (/^(return|yield)\b/.test(line)) return '↩';
  if (/^(func|function|def|pub\s+fn|fn)\b/.test(line)) return 'ƒ';
  if (/^(for|while)\b/.test(line)) return '↻';
  if (/^(if|else|elif|switch|case|match)\b/.test(line)) return '?';
  return BLOCK_META[kind].glyph;
}
