import { Fragment, useId, useMemo, useRef, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { CheckIcon, ChevronDownIcon, ChevronUpIcon, LayersIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import { Chip, DifficultyChip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { ContentFreeChip, freeAriaSuffix } from '@/surfaces/commerce/billing/cards/ContentFreeChip';
import {
  useFreeTierHighlight,
  type FreeTierHighlight,
} from '@/surfaces/learning/learn/premium/freeTier';
import { chromeText } from '@/shell/chromeUi';
import {
  isLessonKind,
  isProblemKind,
  LessonMark,
  ProblemMark,
} from '@/surfaces/learning/learn/marks/LessonMark';
import { ProblemGlyph } from '@/surfaces/learning/learn/marks/ProblemGlyph';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { ProblemTagChips } from '@/surfaces/learning/learn/marks/ProblemTagChips';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { buildProblemRows, type ProblemRowEntry } from './problemRows';
import type { ProblemGroup } from '@/content/problemGroups';
import { canonicalItemId } from '@/lib/content/itemAliases';

/** Virtualize problem lists once a category grows past this size. */
const VIRTUALIZE_PROBLEMS_AT = 12;
const PROBLEM_ROW_ESTIMATE = 36;
const PROBLEM_ROW_WITH_SUMMARY = 56;

export function ProblemList({
  items,
  categoryId,
  isMastered,
  showSummary,
  expandedGroups,
  onToggleGroup,
  onProblem,
  accessory,
}: {
  items: Item[];
  categoryId: string;
  isMastered: (id: string) => boolean;
  showSummary: boolean;
  /** `${categoryId}:${groupId}` keys of expanded stacks across the whole tree. */
  expandedGroups: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  onProblem: (item: Item, categoryId: string) => void;
  accessory?: (item: Item, categoryId: string) => ReactNode;
}) {
  const parentRef = useRef<HTMLUListElement>(null);
  // Hoisted out of ProblemRow: it chains useFreeSetConfig + usePremiumFeature
  // (four-plus context reads) and its own useMemo, and ProblemRow renders
  // once per catalog item — up to VIRTUALIZE_PROBLEMS_AT rows without even
  // counting virtualization. CategoryGrid.tsx/MobileBrowse.tsx already call
  // this once at the list level and reuse it; this brings ProblemRow in line.
  const freeTier = useFreeTierHighlight();
  // Same reason: it chains two external-store subscriptions and three effects.
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const expandedInCategory = useMemo(() => {
    const prefix = `${categoryId}:`;
    const ids = new Set<string>();
    for (const key of expandedGroups) {
      if (key.startsWith(prefix)) ids.add(key.slice(prefix.length));
    }
    return ids;
  }, [expandedGroups, categoryId]);
  const rows = useMemo(
    () => buildProblemRows(items, expandedInCategory),
    [items, expandedInCategory],
  );
  const virtualize = items.length >= VIRTUALIZE_PROBLEMS_AT;

  const virtualizer = useVirtualizer({
    count: virtualize ? rows.length : 0,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (showSummary ? PROBLEM_ROW_WITH_SUMMARY : PROBLEM_ROW_ESTIMATE),
    overscan: 12,
  });

  const renderRow = (row: ProblemRowEntry<Item>, posInSet?: number) => {
    // Only virtualized rows need to state their position: outside the
    // virtualizer every sibling is in the DOM and the AT counts them itself.
    const setSize = posInSet ? rows.length : undefined;
    return row.type === 'stack' ? (
      <ProblemStackRow
        group={row.group}
        items={row.items}
        expanded={expandedInCategory.has(row.group.id)}
        isMastered={isMastered}
        onToggle={() => onToggleGroup(`${categoryId}:${row.group.id}`)}
        setSize={setSize}
        posInSet={posInSet}
      />
    ) : (
      <ProblemRow
        item={row.item}
        categoryId={categoryId}
        mastered={isMastered(row.item.id)}
        showSummary={showSummary}
        nested={row.type === 'member'}
        onProblem={onProblem}
        freeTier={freeTier}
        lockVerdictFor={lockVerdictFor}
        lockHold={lockHold}
        setSize={setSize}
        posInSet={posInSet}
        {...(accessory ? { accessory } : {})}
      />
    );
  };

  const rowKey = (row: ProblemRowEntry<Item>) =>
    row.type === 'stack' ? `stack-${row.group.id}` : row.item.id;

  if (!virtualize) {
    return (
      <ul className="course-tree__problems pb-1">
        {rows.map((row) => (
          <Fragment key={rowKey(row)}>{renderRow(row)}</Fragment>
        ))}
      </ul>
    );
  }

  return (
    <ul
      ref={parentRef}
      className="course-tree__problems max-h-80 overflow-y-auto overscroll-contain pb-1"
    >
      {/* The sizing/offset wrappers sit between <ul> and <li>: drop both out of
          the a11y tree so the <li> they wrap stays the one list item, and give
          it the set position that virtualization hides. */}
      <div
        role="presentation"
        className="relative w-full"
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const row = rows[virtualRow.index]!;
          return (
            <div
              key={rowKey(row)}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              role="presentation"
              className="absolute left-0 top-0 w-full"
              style={{ transform: `translateY(${virtualRow.start}px)` }}
            >
              {renderRow(row, virtualRow.index + 1)}
            </div>
          );
        })}
      </div>
    </ul>
  );
}

function ProblemStackRow({
  group,
  items,
  expanded,
  isMastered,
  onToggle,
  setSize,
  posInSet,
}: {
  group: ProblemGroup;
  items: Item[];
  expanded: boolean;
  isMastered: (id: string) => boolean;
  onToggle: () => void;
  setSize?: number | undefined;
  posInSet?: number | undefined;
}) {
  const companyDescriptionId = useId();
  const representativeId = canonicalItemId(group.memberIds[0] ?? '');
  const canonical = items.find((i) => i.id === representativeId) ?? items[0]!;
  const masteredCount = items.filter((i) => isMastered(i.id)).length;
  return (
    <li
      aria-setsize={setSize}
      aria-posinset={posInSet}
      className="course-tree__problem course-tree__problem--stack group/row flex items-center gap-2 pl-4 pr-2 transition-colors hover:bg-panel/60"
    >
      <button
        tabIndex={0}
        type="button"
        onClick={onToggle}
        aria-label={`${group.title} — ${group.idea}`}
        aria-describedby={companyDescriptionId}
        aria-expanded={expanded}
        className="course-tree__problem-button flex min-w-0 flex-1 items-start gap-2.5 py-1.5 text-left"
      >
        <ProblemMark className="course-tree__problem-mark course-tree__problem-glyph course-tree__stack-glyph mt-0.5 h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'course-tree__problem-title flex items-center gap-1.5 truncate text-ink2 group-hover/row:text-ink',
              chromeText.sm,
            )}
          >
            <span className="truncate">{group.title}</span>
            {masteredCount === items.length && (
              <CheckIcon className="h-3.5 w-3.5 shrink-0 text-good" />
            )}
          </span>
          <span id={companyDescriptionId}>
            <CompanyInterviewTags problem={canonical} compact maxVisible={2} className="mt-1" />
          </span>
        </span>
      </button>
      <span className={cn('shrink-0 font-mono tabular-nums text-ink3', chromeText.xs)}>
        {masteredCount}/{items.length}
      </span>
      <Chip
        mono
        icon={<LayersIcon className="h-3 w-3" />}
        className="!px-1.5 !py-0 shrink-0 text-[length:var(--fs-2xs)]"
      >
        {items.length}
      </Chip>
      {expanded ? (
        <ChevronUpIcon className="h-3.5 w-3.5 shrink-0 text-ink3" />
      ) : (
        <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-ink3" />
      )}
    </li>
  );
}

function ProblemRow({
  item,
  categoryId,
  mastered,
  showSummary,
  nested = false,
  onProblem,
  accessory,
  freeTier,
  lockVerdictFor,
  lockHold,
  setSize,
  posInSet,
}: {
  item: Item;
  categoryId: string;
  mastered: boolean;
  showSummary: boolean;
  nested?: boolean;
  onProblem: (item: Item, categoryId: string) => void;
  accessory?: (item: Item, categoryId: string) => ReactNode;
  /** Hoisted to the list level by ProblemList — see the call site there. */
  freeTier: FreeTierHighlight;
  lockVerdictFor: ReturnType<typeof useCatalogItemVerdict>;
  lockHold: ReturnType<typeof useLockHold>;
  setSize?: number | undefined;
  posInSet?: number | undefined;
}) {
  const lock = catalogLockPresentation(item, lockVerdictFor(item.id), lockHold);
  const showFree = !lock.locked && freeTier.showBadges && freeTier.isFree(item);
  return (
    <li
      aria-setsize={setSize}
      aria-posinset={posInSet}
      className={cn(
        'course-tree__problem group/row flex items-center gap-2 rounded-lg pl-4 pr-2 transition-[background-color,color] hover:bg-panel2/70',
        nested && 'course-tree__problem--nested',
      )}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={() => onProblem(item, categoryId)}
        className="course-tree__problem-button flex min-w-0 flex-1 items-start gap-2.5 py-1.5 text-left"
      >
        {/* Appended to the name rather than an aria-label, so the title and
            summary already inside the button keep announcing. */}
        {lock.locked ? <span className="sr-only">{lock.ariaSuffix}</span> : null}
        {showFree ? <span className="sr-only">{freeAriaSuffix(true)}</span> : null}
        {isLessonKind(item.kind) ? (
          <LessonMark className="course-tree__lesson-mark course-tree__problem-glyph mt-0.5 h-5 w-5 shrink-0" />
        ) : isProblemKind(item.kind) ? (
          <ProblemMark className="course-tree__problem-mark course-tree__problem-glyph mt-0.5 h-5 w-5 shrink-0" />
        ) : (
          <ProblemGlyph
            item={item}
            className="course-tree__problem-glyph mt-0.5 h-5 w-5 shrink-0 rounded-lg text-ink3"
          />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'course-tree__problem-title flex items-center gap-1.5 truncate text-ink2 group-hover/row:text-ink',
              chromeText.sm,
            )}
          >
            <span className="truncate">{item.title}</span>
            {mastered && <CheckIcon className="h-3.5 w-3.5 shrink-0 text-good" />}
          </span>
          {showSummary && item.summary && (
            <span
              className={cn(
                'course-tree__problem-summary mt-0.5 block line-clamp-2 leading-snug text-ink3',
                chromeText.xs,
              )}
            >
              {item.summary}
            </span>
          )}
          <CompanyInterviewTags problem={item} compact maxVisible={2} className="mt-1" />
        </span>
      </button>
      {lock.locked ? (
        <ContentLockChip data-testid="course-tree-lock" unlock={lock.unlock} itemKind={item.kind} />
      ) : null}
      {showFree ? <ContentFreeChip data-testid="course-tree-free" /> : null}
      <ProblemTagChips itemId={item.id} max={2} className="pmk-tags--rowwide" />
      {item.difficulty && <DifficultyChip difficulty={item.difficulty} />}
      <ProblemSaveButton itemId={item.id} variant="row" />
      {accessory?.(item, categoryId)}
    </li>
  );
}
