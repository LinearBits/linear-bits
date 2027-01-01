import { memo, useMemo, type MouseEvent } from 'react';
import { BookmarkIcon, CheckCircle2Icon, CircleIcon, CircleDotIcon, PinIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import { DifficultyChip } from '@linearbits/design/components';
import { useProblemDragSource } from '@/hooks/useProblemDragSource';
import { cn } from '@/lib/utils/cn';
import {
  catalogLockPresentation,
  ContentLockChip,
  lockChipKind,
  lockHoverLabel,
  type LockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import {
  CompanyFrequencyMeter,
  CompanyInterviewTags,
} from '@/surfaces/learning/learn/problems/company-tags';
import { ProblemListPickerPopover } from '@/surfaces/learning/learn/marks/ProblemListPickerPopover';
import { useStudioItemPrefetch } from '@/surfaces/learning/learn/studio/useStudioItemPrefetch';
import { buildWorkspaceEntryUrl } from '@/store/navigation/shareState';
import { toggleBookmark, useIsBookmarked } from '@/store/persistence/bookmarks';
import {
  librarySaveLabel,
  useBookmarkAccountPending,
} from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import type { LearningItemState } from '@/store/study';
import { isLessonKind, isProblemKind, KindMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { LibraryGameCell } from './LibraryGameCell';
import { libraryGameFor, type LibraryGameProgress } from '@/store/study/libraryGames';
import { LibraryHoverCard } from './LibraryHoverCard';
import {
  kindLabel,
  libraryPreviewMeta,
  libraryStatusHelp,
  librarySubline,
} from '@/store/study/libraryPreview';
import { statusLabel, statusTone } from '@/store/study/studioTableCells';
import { ProblemVerifiedBadge } from '@/surfaces/learning/learn/problems/verified/ProblemVerifiedBadge';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { useProblemVerifiedAt } from '@/lib/problem/problemVerificationStore';

const STATUS_ICON = {
  'not-started': CircleIcon,
  'in-progress': CircleDotIcon,
  completed: CheckCircle2Icon,
  mastered: CheckCircle2Icon,
} as const;

const KIND_MARK: Readonly<Record<string, string>> = {
  problem: 'P',
  reading: 'L',
  quiz: 'Q',
};

/** A plain click opens in place; modified and middle clicks keep the link's own behavior. */
function isPlainClick(event: MouseEvent): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/** A drag that selected text inside this row is a copy, not a request to open it. */
function selectsTextIn(row: HTMLElement): boolean {
  const selection = typeof window === 'undefined' ? null : window.getSelection();
  if (!selection || selection.isCollapsed || !selection.toString()) return false;
  return Boolean(selection.anchorNode && row.contains(selection.anchorNode));
}

export const LibraryRow = memo(function LibraryRow({
  item,
  index,
  topic,
  topicId,
  state,
  verdict,
  isMobile,
  comfortable,
  blindMode,
  showGames,
  gameProgress,
  lastOpened,
  lockHold,
  liveUnlockCost,
  problemUnlockBalance,
  onOpen,
  onPickTopic,
  onSelectCompany,
  onSetLibraryLead,
  libraryPinRank,
  libraryPinBusy,
  memberListIds,
}: {
  item: Item;
  index: number;
  topic: string;
  topicId: string | null;
  state: LearningItemState;
  verdict: CatalogAccessVerdict;
  isMobile: boolean;
  comfortable: boolean;
  blindMode?: boolean;
  showGames: boolean;
  gameProgress: LibraryGameProgress | null;
  lastOpened: boolean;
  /** Wallet and plan reads, taken once by the table rather than per row. */
  lockHold: LockHold;
  liveUnlockCost: number | null;
  problemUnlockBalance: number | null;
  onOpen: (id: string) => void;
  onPickTopic?: (categoryId: string) => void;
  onSelectCompany?: (companyId: string) => void;
  onSetLibraryLead?: (id: string) => void;
  libraryPinRank?: number;
  libraryPinBusy?: boolean;
  memberListIds?: ReadonlySet<string>;
}) {
  // Same answer as useQuotedProblemTokenCost(item.kind, item.unlock), from the
  // one list-level price.
  const problemTokenCost =
    item.kind === 'problem' && lockChipKind(item.unlock) === 'plan' ? liveUnlockCost : null;
  const lock = catalogLockPresentation(item, verdict, lockHold);
  const marksOn = useFeatureFlag('problem_marks');
  const bookmarkPending = useBookmarkAccountPending();
  const saved = useIsBookmarked(item.id) && !bookmarkPending;
  const { cancel, prefetchNow, prefetchOnHover } = useStudioItemPrefetch(item, lock.locked);
  const drag = useProblemDragSource(item.id);
  const StatusIcon = STATUS_ICON[state.status];
  const preview = useMemo(() => libraryPreviewMeta(item, topic, state), [item, topic, state]);
  // The link's own label hides the seal from screen readers, so the label says it.
  const verified =
    Boolean(useProblemVerifiedAt(canonicalItemId(item.id))) && isProblemKind(item.kind);
  const href = useMemo(() => buildWorkspaceEntryUrl({ itemId: item.id }), [item.id]);
  const game = showGames ? libraryGameFor(item) : null;
  const subline = comfortable && !blindMode ? librarySubline(item) : '';
  const mobileMeta = isMobile && !blindMode && topic !== '—' ? topic : '';
  const hoverOff = isMobile;
  const open = () => {
    prefetchNow();
    onOpen(item.id);
  };
  const onRowClick = (event: MouseEvent<HTMLTableRowElement>) => {
    if ((event.target as HTMLElement).closest('button, a, input')) return;
    if (selectsTextIn(event.currentTarget)) return;
    open();
  };

  return (
    <tr
      className={cn('studio-library-table__row', lastOpened && 'is-last-opened')}
      data-library-row
      data-library-id={item.id}
      data-status={state.status}
      onClick={onRowClick}
      {...drag}
    >
      <td className="studio-library-table__status">
        <LibraryHoverCard disabled={hoverOff} content={<p>{libraryStatusHelp(state.status)}</p>}>
          <span
            className={cn('studio-library-table__status-mark', statusTone(state.status))}
            role="img"
            aria-label={statusLabel(state.status)}
          >
            <StatusIcon className="h-3.5 w-3.5" aria-hidden />
          </span>
        </LibraryHoverCard>
      </td>
      {isMobile ? null : <td className="studio-library-table__num">{index}</td>}
      <td className="studio-library-table__title">
        <div className="studio-library-table__title-row">
          {lock.locked ? (
            <LibraryHoverCard
              disabled={hoverOff}
              content={
                <p>
                  {lockHoverLabel(
                    lock.unlock,
                    item.kind,
                    lockHold,
                    problemTokenCost,
                    problemUnlockBalance,
                  )}
                </p>
              }
            >
              <ContentLockChip
                data-testid="studio-gallery-lock"
                unlock={lock.unlock}
                itemKind={item.kind}
                hold={lockHold}
                tokenCost={problemTokenCost}
                iconOnly
                className="studio-library-table__lock shrink-0"
              />
            </LibraryHoverCard>
          ) : null}
          <LibraryHoverCard
            className="studio-library-hover--title"
            disabled={hoverOff}
            content={
              <div className="studio-library-hover__body">
                <p className="studio-library-hover__title">
                  <KindMark kind={item.kind} />
                  <span className="studio-library-hover__title-text">{preview.title}</span>
                </p>
                {preview.blurb ? (
                  <p className="studio-library-hover__blurb">{preview.blurb}</p>
                ) : null}
                <p className="studio-library-hover__facts">{preview.facts.join(' · ')}</p>
              </div>
            }
          >
            <a
              href={href}
              data-library-row-link
              draggable={false}
              onClick={(event) => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                open();
              }}
              onMouseEnter={prefetchOnHover}
              onMouseLeave={cancel}
              onFocus={prefetchOnHover}
              onBlur={cancel}
              className={cn(
                'studio-library-table__open',
                !blindMode &&
                  item.difficulty &&
                  `studio-library-table__open--${item.difficulty.toLowerCase()}`,
              )}
              aria-label={`Open ${item.title}${verified ? ', verified' : ''}${lock.ariaSuffix}`}
            >
              <KindMark kind={item.kind} className="studio-library-table__kind-mark" />
              <span className="studio-library-table__open-text">{item.title}</span>
              {isProblemKind(item.kind) ? (
                <ProblemVerifiedBadge itemId={item.id} className="studio-library-table__verified" />
              ) : null}
            </a>
          </LibraryHoverCard>
          {isLessonKind(item.kind) || isProblemKind(item.kind) ? null : (
            <LibraryHoverCard disabled={hoverOff} content={<p>{kindLabel(item.kind)}</p>}>
              <span
                className="studio-library-table__kind"
                role="img"
                aria-label={kindLabel(item.kind)}
              >
                {KIND_MARK[item.kind] ?? '·'}
              </span>
            </LibraryHoverCard>
          )}
          {isMobile && item.difficulty && !blindMode ? (
            <DifficultyChip difficulty={item.difficulty} />
          ) : null}
          <span className="studio-library-table__tags">
            <CompanyInterviewTags
              problem={item}
              compact
              maxVisible={2}
              {...(onSelectCompany ? { onSelectCompany } : {})}
            />
          </span>
          {item.kind === 'problem' && onSetLibraryLead ? (
            <button
              tabIndex={libraryPinBusy ? -1 : 0}
              type="button"
              className={cn(
                'studio-library-table__operator-pin nodrag nowheel',
                libraryPinRank === 0 && 'is-on',
              )}
              aria-label={
                libraryPinRank === 0
                  ? `Remove ${item.title} from Recommended lead`
                  : `Make ${item.title} first in Recommended`
              }
              aria-pressed={libraryPinRank === 0}
              title={
                libraryPinRank === 0 ? 'Remove from Recommended lead' : 'Make first in Recommended'
              }
              disabled={libraryPinBusy}
              onClick={(event) => {
                event.stopPropagation();
                onSetLibraryLead(item.id);
              }}
            >
              <PinIcon className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
          {marksOn ? (
            <>
              {isProblemKind(item.kind) ? (
                <ProblemListPickerPopover
                  itemId={item.id}
                  variant="row"
                  {...(memberListIds ? { memberListIds } : {})}
                />
              ) : null}
              <button
                tabIndex={0}
                type="button"
                data-library-save
                className={cn('studio-library-table__save nodrag nowheel', saved && 'is-on')}
                aria-pressed={saved}
                aria-label={
                  bookmarkPending
                    ? `Sign in to save ${item.title}`
                    : librarySaveLabel(item.title, saved)
                }
                onClick={(event) => {
                  event.stopPropagation();
                  if (!bookmarkPending) toggleBookmark(item.id);
                }}
              >
                <BookmarkIcon className="h-3.5 w-3.5" aria-hidden />
              </button>
            </>
          ) : null}
        </div>
        {mobileMeta || subline ? (
          <p className="studio-library-table__sub">
            {[mobileMeta, subline].filter(Boolean).join(' · ')}
          </p>
        ) : null}
      </td>
      {isMobile ? null : (
        <td className="studio-library-table__topic">
          {blindMode ? (
            <span className="text-[12px] text-ink3">Hidden</span>
          ) : topicId && onPickTopic ? (
            <LibraryHoverCard disabled={hoverOff} content={<p>{`Filter the table to ${topic}`}</p>}>
              <button
                tabIndex={0}
                type="button"
                className="studio-library-table__topic-btn"
                onClick={(event) => {
                  event.stopPropagation();
                  onPickTopic(topicId);
                }}
                aria-label={`Filter to ${topic}`}
              >
                {topic}
              </button>
            </LibraryHoverCard>
          ) : (
            topic
          )}
        </td>
      )}
      {isMobile ? null : (
        <td className="studio-library-table__freq">
          {isProblemKind(item.kind) ? (
            <CompanyFrequencyMeter problem={item} />
          ) : (
            <span className="text-ink3">—</span>
          )}
        </td>
      )}
      {showGames ? (
        <td className="studio-library-table__game">
          {game && gameProgress ? (
            <LibraryGameCell
              item={item}
              game={game}
              progress={gameProgress}
              compact={isMobile}
              hoverOff={hoverOff}
            />
          ) : (
            <span className="studio-library-table__none">
              <span aria-hidden>—</span>
              <span className="sr-only">No game</span>
            </span>
          )}
        </td>
      ) : null}
      {isMobile ? null : (
        <td className="studio-library-table__diff">
          {blindMode ? (
            <span className="rounded border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-[10px] text-ink3">
              Hidden
            </span>
          ) : item.difficulty ? (
            <LibraryHoverCard disabled={hoverOff} content={<p>{item.difficulty}</p>}>
              <DifficultyChip difficulty={item.difficulty} />
            </LibraryHoverCard>
          ) : (
            <span className="text-ink3">—</span>
          )}
        </td>
      )}
    </tr>
  );
});
