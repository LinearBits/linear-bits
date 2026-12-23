import { CircleIcon, CircleCheckBigIcon, type LucideIcon } from 'lucide-react';
import type { ItemKind } from '@/content/types';
import { lockAriaSuffix, type LockHold } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { LessonMark, ProblemMark } from '@/surfaces/learning/learn/marks/LessonMark';
import type { MapCardData, MapNodeStatus } from '@/domain/learn/mapTypes';
import { completionPercent } from '@/lib/utils/completionPercent';

/**
 * The single status vocabulary for the whole learning map: one label and one
 * tone per learner status, read by the rail rows/legend, the canvas card, and
 * the minimap — so a status never reads two ways (e.g. "Available" vs "Ready").
 */
export interface StatusMeta {
  label: string;
  /** Theme token driving the status colour everywhere (dot, minimap, ring). */
  tone: string;
}

export const STATUS_META: Record<MapNodeStatus, StatusMeta> = {
  mastered: { label: 'Mastered', tone: 'var(--good)' },
  'review-due': { label: 'Review due', tone: 'var(--warn)' },
  'in-progress': { label: 'In progress', tone: 'var(--accent)' },
  available: { label: 'Available', tone: 'var(--ink3)' },
  locked: { label: 'Locked', tone: 'var(--edge)' },
};

const KIND_ICON: Record<ItemKind, LucideIcon> = {
  problem: ProblemMark,
  reading: LessonMark,
  quiz: CircleCheckBigIcon,
};

/** Glyph for an item kind — the same on the canvas card and the rail row. */
export function kindIcon(kind: ItemKind | undefined): LucideIcon {
  return kind ? (KIND_ICON[kind] ?? CircleIcon) : CircleIcon;
}

/**
 * Composed accessible name for a map card, built once so it can live on the
 * focusable ReactFlow node wrapper (via node.ariaLabel) rather than an inner
 * div that never receives focus.
 */
export function cardAriaLabel(data: MapCardData, hold: LockHold = null): string {
  const label = [
    data.title,
    data.variant === 'item' ? data.kind : data.variant === 'course' ? 'topic' : data.variant,
    STATUS_META[data.status].label,
    data.difficulty ?? null,
    // Course rings fill with completion; item rings fill with proficiency.
    data.progress > 0 && data.progress < 1
      ? `${completionPercent(data.progress, 1)}% ${data.variant === 'item' ? 'proficiency' : 'complete'}`
      : null,
    data.beacon ? 'up next' : null,
    data.status === 'locked' && data.blockedBy?.length
      ? `unlocks after ${data.blockedBy.join(', ')}`
      : null,
  ]
    .filter(Boolean)
    .join(', ');
  if (!data.paywallLocked) return label;
  const suffix = lockAriaSuffix(
    {
      locked: true,
      ...(data.unlock ? { unlock: data.unlock } : {}),
      ...(data.kind ? { kind: data.kind } : {}),
    },
    hold,
  );
  return `${label}${suffix || ', locked'}`;
}
