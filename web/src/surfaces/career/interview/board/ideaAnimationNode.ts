/**
 * Pure helpers behind the Ideas-board animation card: which replay a card
 * plays, how a card is made for a problem, and the step-following rule that
 * keeps a room on the same frame.
 */
import type { Item } from '@/content/types';
import { listProblemAnimations } from '@/content/problemAnimations';
import { humanizeId } from './appEntities/appEntityText';
import type { IdeaNote, IdeaNotePreset } from './ideaBoardDocument';

export const ANIMATION_CARD_SIZE = { width: 520, height: 560 } as const;

interface AnimationChoice {
  id: string;
  title: string;
  variant?: string | undefined;
}

/** "Two Sum · replay", or the variant's own name for a secondary replay. */
export function animationTitle(problemTitle: string, variant?: AnimationChoice | null): string {
  if (variant?.variant) return `${problemTitle} · ${variant.variant}`;
  return `${problemTitle} · replay`;
}

/** The card for a problem's replay; `animationId` picks a non-default variant. */
export function animationPreset(
  problemId: string,
  item: Pick<Item, 'id' | 'pluginId' | 'title'> | undefined,
  animationId?: string | null,
  title?: string | null,
): IdeaNotePreset | null {
  if (!problemId) return null;
  const animations = item ? listProblemAnimations(item) : [];
  const variant = animationId ? animations.find((entry) => entry.id === animationId) : undefined;
  const chosen = variant ?? (animations.length && animationId ? null : undefined);
  const keep = variant ? variant.id : !animations.length && animationId ? animationId : null;
  return {
    kind: 'animation',
    title: (title ?? animationTitle(item?.title ?? humanizeId(problemId), chosen)).slice(0, 100),
    referenceId: problemId,
    color: 'lavender',
    ...(keep ? { meta: { animation: keep } } : {}),
  };
}

/** The replay this card plays: its chosen variant while the problem still has it, else the default. */
export function resolveAnimationId(
  note: Pick<IdeaNote, 'meta'>,
  animations: readonly AnimationChoice[],
): string | null {
  const wanted = typeof note.meta.animation === 'string' ? note.meta.animation : null;
  if (wanted && animations.some((entry) => entry.id === wanted)) return wanted;
  return animations[0]?.id ?? null;
}

/** The next replay variant after the current one (wrapping); null with fewer than two. */
export function nextAnimationId(
  current: string | null,
  animations: readonly AnimationChoice[],
): string | null {
  if (animations.length < 2) return null;
  const index = animations.findIndex((entry) => entry.id === current);
  return animations[(index + 1) % animations.length]?.id ?? null;
}

/**
 * The frame to jump to so this viewer matches the room: the shared step when
 * it is a frame someone else chose (not ours, and not our own last write
 * echoing back). null means stay put.
 */
export function stepToFollow(
  shared: unknown,
  local: number,
  total: number,
  lastWritten: number | null,
): number | null {
  if (typeof shared !== 'number' || !Number.isFinite(shared) || total <= 0) return null;
  const step = Math.max(0, Math.min(total - 1, Math.round(shared)));
  if (step === local || step === lastWritten) return null;
  return step;
}
