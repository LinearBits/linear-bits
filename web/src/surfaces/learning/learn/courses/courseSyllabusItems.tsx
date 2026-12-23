import { memo } from 'react';
import {
  ArrowRightIcon,
  CircleCheckIcon,
  CircleDotIcon,
  CircleIcon,
  LockIcon,
  RotateCcwIcon,
} from 'lucide-react';
import type { Difficulty } from '@/content/types';
import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import { cn } from '@/lib/utils/cn';
import { ContentLockChip } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import type { MapCardData } from '@/domain/learn/mapTypes';
import { KIND_LABEL, MATERIAL_META } from './courseVisuals';
import { MATERIAL_OF_KIND, MATERIAL_ORDER, type MaterialKind } from './coursesDashboardModel';

export const COLLAPSE_AT = 8;
export const DIFFICULTIES: readonly Difficulty[] = ['Easy', 'Medium', 'Hard'];

export type MaterialFilter = 'all' | MaterialKind;
export type DifficultyFilter = 'all' | Difficulty;

export interface SyllabusSection {
  id: string;
  index: number;
  title: string;
  summary: string;
  cards: MapCardData[];
  required: number;
  done: number;
  optional: boolean;
}

export function isRequiredCard(card: MapCardData): boolean {
  return isRequiredCurriculumItem({
    requiredForCompletion: card.requiredForCompletion ?? true,
    curriculumRole: card.curriculumRole ?? 'core',
  });
}

export function isDone(card: MapCardData): boolean {
  return card.completed === true || card.status === 'mastered';
}

/** Done and not due for review — what "Hide finished" hides. */
export function isFinished(card: MapCardData): boolean {
  return isDone(card) && card.status !== 'review-due';
}

export function materialOf(card: MapCardData): MaterialKind {
  return MATERIAL_OF_KIND[card.kind ?? 'problem'];
}

export function isPrereqLocked(card: MapCardData): boolean {
  return card.status === 'locked' && !card.paywallLocked;
}

export function StatusGlyph({ card, size = 15 }: { card: MapCardData; size?: number }) {
  if (card.status === 'review-due') return <RotateCcwIcon size={size} aria-hidden="true" />;
  if (isDone(card)) return <CircleCheckIcon size={size} aria-hidden="true" />;
  if (card.status === 'locked') return <LockIcon size={size - 1} aria-hidden="true" />;
  if (card.status === 'in-progress') return <CircleDotIcon size={size} aria-hidden="true" />;
  return <CircleIcon size={size} aria-hidden="true" />;
}

function statusWord(card: MapCardData): string {
  if (card.status === 'review-due') return 'review due';
  if (isDone(card)) return 'done';
  if (card.paywallLocked) return 'locked by plan';
  if (card.status === 'locked') return 'locked';
  if (card.status === 'in-progress') return 'in progress';
  return 'not started';
}

export function cardLabel(card: MapCardData, lockLabel?: string): string {
  // A plan lock's reason (sign in, token, Pro) lives in the shared map label;
  // the lock chip itself is hidden from screen readers.
  if (card.paywallLocked && lockLabel) return lockLabel;
  return [
    card.title,
    KIND_LABEL[card.kind ?? 'problem'],
    statusWord(card),
    card.difficulty ?? null,
    card.beacon ? 'up next' : null,
    isPrereqLocked(card) && card.blockedBy?.length
      ? `unlocks after ${card.blockedBy.join(', ')}`
      : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/** Stable sort into Learn → Practice → Check, keeping catalog order inside each. */
export function byMaterial(cards: readonly MapCardData[]): MapCardData[] {
  return MATERIAL_ORDER.flatMap((kind) => cards.filter((card) => materialOf(card) === kind));
}

function ctaFor(card: MapCardData, verb: string): string {
  if (card.status === 'review-due') return 'Review';
  return isDone(card) ? 'Revisit' : verb;
}

interface ItemViewProps {
  card: MapCardData;
  /** Accessible name, built once by the page. */
  label: string;
  verb: string;
  /** The section header already says "Extra practice"; a tag on every item is noise. */
  inOptionalSection: boolean;
  onOpen: (card: MapCardData) => void;
}

function ItemTags({ card, inOptionalSection }: Pick<ItemViewProps, 'card' | 'inOptionalSection'>) {
  return (
    <>
      {card.beacon ? <span className="syllabus-tag syllabus-tag--next">Up next</span> : null}
      {!isRequiredCard(card) && !inOptionalSection ? (
        <span className="syllabus-tag">Optional</span>
      ) : null}
    </>
  );
}

function ItemMeta({ card }: { card: MapCardData }) {
  const blocked = isPrereqLocked(card) && card.blockedBy?.length;
  if (!card.difficulty && !card.meta && !blocked) return null;
  return (
    <span className="syllabus-row__meta">
      {card.difficulty ? (
        <span className={cn('syllabus-diff', `syllabus-diff--${card.difficulty.toLowerCase()}`)}>
          {card.difficulty}
        </span>
      ) : null}
      {card.meta ? <span>{card.meta}</span> : null}
      {blocked ? <span>After {card.blockedBy?.join(', ')}</span> : null}
    </span>
  );
}

/** Memoized: a large section re-renders on every filter toggle and progress tick. */
export const SyllabusCard = memo(function SyllabusCard({
  card,
  label,
  material,
  inOptionalSection,
  onOpen,
}: Omit<ItemViewProps, 'verb'> & { material: MaterialKind }) {
  const locked = isPrereqLocked(card);
  const meta = MATERIAL_META[material];
  const MIcon = meta.icon;
  return (
    <li>
      <button
        tabIndex={0}
        type="button"
        className={cn(
          'syllabus-card',
          `syllabus-card--${card.status}`,
          isDone(card) && 'is-done',
          card.beacon && 'is-next',
          card.active && 'is-active',
        )}
        data-material={material}
        // Still focusable, so keyboard and screen-reader users hear what unlocks it.
        aria-disabled={locked || undefined}
        onClick={() => {
          if (!locked) onOpen(card);
        }}
        aria-label={label}
      >
        <span className="syllabus-card__head">
          <span className="syllabus-card__kind">
            <MIcon size={12} aria-hidden="true" />
            {meta.label}
          </span>
          {card.sequence ? (
            <span className="syllabus-card__index">
              {String(card.sequence.index).padStart(2, '0')}
            </span>
          ) : null}
          <span className="syllabus-card__status">
            <StatusGlyph card={card} size={13} />
          </span>
        </span>
        <span className="syllabus-card__body">
          <span className="syllabus-card__title">{card.title}</span>
          <span className="syllabus-card__tags">
            <ItemTags card={card} inOptionalSection={inOptionalSection} />
          </span>
          <ItemMeta card={card} />
          <span className="syllabus-card__foot">
            {card.paywallLocked ? (
              <ContentLockChip unlock={card.unlock} itemKind={card.kind} />
            ) : null}
            {!locked ? (
              <span className="syllabus-card__cta" aria-hidden="true">
                {ctaFor(card, meta.verb)}
                <ArrowRightIcon size={12} />
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
});

export function SyllabusRow({ card, label, verb, inOptionalSection, onOpen }: ItemViewProps) {
  const locked = isPrereqLocked(card);
  return (
    <li>
      <button
        tabIndex={0}
        type="button"
        className={cn(
          'syllabus-row',
          `syllabus-row--${card.status}`,
          isDone(card) && 'is-done',
          card.beacon && 'is-next',
          card.active && 'is-active',
        )}
        // Still focusable, so keyboard and screen-reader users hear what unlocks it.
        aria-disabled={locked || undefined}
        onClick={() => {
          if (!locked) onOpen(card);
        }}
        aria-label={label}
      >
        <span className="syllabus-row__status">
          <StatusGlyph card={card} />
        </span>
        <span className="syllabus-row__body">
          <span className="syllabus-row__title">
            {card.title}
            <ItemTags card={card} inOptionalSection={inOptionalSection} />
          </span>
          <ItemMeta card={card} />
        </span>
        {card.paywallLocked ? (
          <ContentLockChip
            unlock={card.unlock}
            itemKind={card.kind}
            className="syllabus-row__lock"
          />
        ) : null}
        {!locked ? (
          <span className="syllabus-row__cta" aria-hidden="true">
            {ctaFor(card, verb)}
            <ArrowRightIcon size={12} />
          </span>
        ) : null}
      </button>
    </li>
  );
}
