// @ts-nocheck
import React, { useMemo } from 'react';
import { FileTextIcon, HashIcon, AlignLeftIcon, ClockIcon } from 'lucide-react';
import type { Block } from './types';
import { stripHtml } from './serialize';

interface EditorStatusBarProps {
  blocks?: Block[];
  isDark?: boolean;
}

interface BlockTextStats {
  readonly content: unknown;
  readonly plainLength: number;
  readonly words: number;
  readonly trimmedLen: number;
  readonly leadingSpaces: number;
  readonly trailingSpaces: number;
}

const blockStatsCache = new WeakMap<Block, BlockTextStats>();

function getBlockTextStats(block: Block): BlockTextStats {
  const cached = blockStatsCache.get(block);
  if (cached && cached.content === block.content) {
    return cached;
  }
  const plain = typeof block.content === 'string' ? stripHtml(block.content) : '';
  const trimmedStart = plain.trimStart();
  const trimmed = trimmedStart.trimEnd();
  const trimmedLen = trimmed.length;
  const leadingSpaces = plain.length - trimmedStart.length;
  const trailingSpaces = trimmedStart.length - trimmedLen;
  const words = trimmedLen ? trimmed.split(/\s+/).length : 0;
  const entry: BlockTextStats = {
    content: block.content,
    plainLength: plain.length,
    words,
    trimmedLen,
    leadingSpaces,
    trailingSpaces,
  };
  blockStatsCache.set(block, entry);
  return entry;
}

export default function EditorStatusBar({ blocks = [], isDark }: EditorStatusBarProps) {
  const stats = useMemo(() => {
    let words = 0;
    let firstNonEmpty = -1;
    let lastNonEmpty = -1;
    const entries: BlockTextStats[] = new Array(blocks.length);

    for (let i = 0; i < blocks.length; i += 1) {
      const entry = getBlockTextStats(blocks[i]!);
      entries[i] = entry;
      words += entry.words;
      if (entry.trimmedLen > 0) {
        if (firstNonEmpty === -1) firstNonEmpty = i;
        lastNonEmpty = i;
      }
    }

    let chars = 0;
    if (firstNonEmpty !== -1) {
      if (firstNonEmpty === lastNonEmpty) {
        chars = entries[firstNonEmpty]!.trimmedLen;
      } else {
        for (let i = firstNonEmpty; i <= lastNonEmpty; i += 1) {
          chars += entries[i]!.plainLength;
        }
        chars +=
          lastNonEmpty -
          firstNonEmpty -
          entries[firstNonEmpty]!.leadingSpaces -
          entries[lastNonEmpty]!.trailingSpaces;
      }
    }

    const readTime = words ? Math.max(1, Math.ceil(words / 200)) : 0;
    return { words, chars, blocks: blocks.length, readTime };
  }, [blocks]);

  const items = [
    { icon: FileTextIcon, label: `${stats.blocks} ${stats.blocks === 1 ? 'block' : 'blocks'}` },
    { icon: AlignLeftIcon, label: `${stats.words} ${stats.words === 1 ? 'word' : 'words'}` },
    { icon: HashIcon, label: `${stats.chars} ${stats.chars === 1 ? 'char' : 'chars'}` },
    { icon: ClockIcon, label: `${stats.readTime} min read` },
  ];

  return (
    <div
      className={`block-editor-status-bar flex items-center gap-4 px-6 py-1.5 border-t select-none ${
        isDark ? 'border-slate-800/60 bg-slate-900/40' : 'border-slate-100 bg-slate-50/50'
      }`}
    >
      {items.map(({ icon: Icon, label }) => (
        <div
          key={label}
          className={`flex items-center gap-1.5 text-[10px] font-medium ${
            isDark ? 'text-slate-500' : 'text-slate-400'
          }`}
        >
          <Icon className="w-3 h-3" />
          {label}
        </div>
      ))}
    </div>
  );
}
