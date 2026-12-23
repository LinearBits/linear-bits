import { useEffect, useId, useRef } from 'react';
import {
  ArrowRightIcon,
  CircleIcon,
  CircleCheckIcon,
  CircleDotIcon,
  LockIcon,
  PlayIcon,
  RotateCcwIcon,
  XIcon,
} from 'lucide-react';
import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import type { MapCardData } from '@/domain/learn/mapTypes';
import { cn } from '@/lib/utils/cn';
import { ContentLockChip } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { KIND_LABEL, MATERIAL_META } from '@/surfaces/learning/learn/courses/courseVisuals';
import {
  MATERIAL_OF_KIND,
  MATERIAL_ORDER,
} from '@/surfaces/learning/learn/courses/coursesDashboardModel';

export interface ChapterDrawerModel {
  readonly id: string;
  readonly index: number;
  readonly title: string;
  readonly summary?: string;
  readonly eyebrow: string;
  readonly done: number;
  readonly total: number;
  readonly optional?: boolean;
  readonly syllabusCourseId: string;
  readonly syllabusChapterId?: string;
  readonly items: readonly MapCardData[];
  readonly lockLabels?: ReadonlyMap<string, string>;
}

function isDone(card: MapCardData): boolean {
  return card.completed === true || card.status === 'mastered';
}

function isPrereqLocked(card: MapCardData): boolean {
  return card.status === 'locked' && !card.paywallLocked;
}

function isRequired(card: MapCardData): boolean {
  return isRequiredCurriculumItem({
    requiredForCompletion: card.requiredForCompletion ?? true,
    curriculumRole: card.curriculumRole ?? 'core',
  });
}

function StepStatusIcon({ card }: { card: MapCardData }) {
  if (card.status === 'review-due') {
    return <RotateCcwIcon className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />;
  }
  if (isDone(card)) {
    return <CircleCheckIcon className="h-3.5 w-3.5 shrink-0 text-good" aria-hidden="true" />;
  }
  if (card.status === 'locked') {
    return <LockIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />;
  }
  if (card.status === 'in-progress') {
    return <CircleDotIcon className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />;
  }
  return <CircleIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />;
}

export function CourseChapterDrawer({
  chapter,
  onClose,
  onOpenItem,
  onOpenSyllabus,
}: {
  chapter: ChapterDrawerModel;
  onClose: () => void;
  onOpenItem: (itemId: string, courseId: string) => void;
  onOpenSyllabus: (courseId: string, chapterId?: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();
  const pressedOutside = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    const handleClose = () => {
      // Ignore stale async `close` events queued by React StrictMode cleanup
      // when the dialog has already been synchronously re-opened.
      if (!dialog.open) onCloseRef.current();
    };
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) dialog.close();
    };
  }, []);

  const outsideDialog = (clientX: number, clientY: number) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom
    );
  };

  const nextCard =
    chapter.items.find((c) => c.status === 'review-due') ??
    chapter.items.find((c) => c.beacon && !isPrereqLocked(c)) ??
    chapter.items.find((c) => !isDone(c) && !isPrereqLocked(c)) ??
    chapter.items.find((c) => !isPrereqLocked(c));

  const pct = chapter.total > 0 ? Math.round((chapter.done / chapter.total) * 100) : 0;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      data-testid="course-chapter-drawer"
      className="atlas-drawer"
      onPointerDown={(event) => {
        if ('closedBy' in HTMLDialogElement.prototype) return;
        pressedOutside.current = outsideDialog(event.clientX, event.clientY);
      }}
      onPointerUp={(event) => {
        if ('closedBy' in HTMLDialogElement.prototype) return;
        if (pressedOutside.current && outsideDialog(event.clientX, event.clientY)) {
          dialogRef.current?.close();
        }
        pressedOutside.current = false;
      }}
    >
      <div className="atlas-drawer__head">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink3">
              {chapter.eyebrow} · {String(chapter.index).padStart(2, '0')}
            </div>
            <h1 id={titleId} className="m-0 mt-0.5 text-base font-semibold text-ink">
              {chapter.title}
            </h1>
            {chapter.summary ? (
              <p className="m-0 mt-1 text-xs leading-relaxed text-ink2">{chapter.summary}</p>
            ) : null}
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={() => dialogRef.current?.close() ?? onClose()}
            aria-label="Close chapter drawer"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink3 transition hover:bg-panel2 hover:text-ink"
          >
            <XIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {nextCard ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                onClose();
                onOpenItem(nextCard.refId, chapter.syllabusCourseId);
              }}
              className="atlas-btn atlas-btn--primary"
            >
              {nextCard.status === 'review-due' ? (
                <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <PlayIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {nextCard.status === 'review-due'
                  ? 'Review'
                  : chapter.done > 0
                    ? 'Continue'
                    : 'Start'}
              </span>
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              onClose();
              onOpenSyllabus(chapter.syllabusCourseId, chapter.syllabusChapterId);
            }}
            className="atlas-btn"
          >
            <span>Open full syllabus</span>
            <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="ml-auto font-mono text-xs tabular-nums text-ink3">
            {chapter.optional ? 'Extra practice' : `${chapter.done}/${chapter.total} (${pct}%)`}
          </span>
        </div>
      </div>

      <div className="atlas-drawer__body">
        {chapter.items.length === 0 ? (
          <p className="py-8 text-center text-xs text-ink3">No items in this section yet.</p>
        ) : (
          <div className="space-y-4">
            {MATERIAL_ORDER.map((kind) => {
              const group = chapter.items.filter(
                (card) => MATERIAL_OF_KIND[card.kind ?? 'problem'] === kind,
              );
              if (group.length === 0) return null;
              const meta = MATERIAL_META[kind];
              const KIcon = meta.icon;
              return (
                <section key={kind} className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink3">
                    <KIcon size={12} aria-hidden="true" />
                    <span>{meta.label}</span>
                    <span className="font-mono text-[10px] font-normal">({group.length})</span>
                  </div>
                  <ol className="m-0 grid list-none gap-1 p-0">
                    {group.map((card) => {
                      const locked = isPrereqLocked(card);
                      const label =
                        card.paywallLocked && chapter.lockLabels?.get(card.refId)
                          ? chapter.lockLabels.get(card.refId)!
                          : `${card.title}, ${KIND_LABEL[card.kind ?? 'problem']}`;
                      return (
                        <li key={card.refId}>
                          <button
                            tabIndex={0}
                            type="button"
                            aria-disabled={locked || undefined}
                            aria-label={label}
                            onClick={() => {
                              if (locked) return;
                              onClose();
                              onOpenItem(card.refId, chapter.syllabusCourseId);
                            }}
                            className={cn(
                              'flex w-full items-center gap-2.5 rounded-md border px-3 py-2 text-left text-xs transition',
                              locked
                                ? 'cursor-not-allowed border-transparent bg-transparent text-ink3 opacity-65'
                                : card.beacon
                                  ? 'border-accent/45 bg-accent/8 text-ink hover:border-accent'
                                  : 'border-border-muted bg-surface-100 text-ink hover:border-border-stronger',
                            )}
                          >
                            <StepStatusIcon card={card} />
                            <span className="min-w-0 flex-1">
                              <span
                                className={cn(
                                  'block truncate font-medium',
                                  isDone(card) && 'text-ink2',
                                )}
                              >
                                {card.title}
                              </span>
                              <span className="flex flex-wrap items-center gap-2 text-[11px] text-ink3">
                                {card.difficulty ? <span>{card.difficulty}</span> : null}
                                {card.meta ? <span>{card.meta}</span> : null}
                                {!isRequired(card) && !chapter.optional ? (
                                  <span>Optional</span>
                                ) : null}
                                {locked && card.blockedBy?.length ? (
                                  <span>After {card.blockedBy.join(', ')}</span>
                                ) : null}
                              </span>
                            </span>
                            {card.paywallLocked ? (
                              <ContentLockChip unlock={card.unlock} itemKind={card.kind} />
                            ) : null}
                            {card.beacon ? (
                              <span className="shrink-0 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                                Up next
                              </span>
                            ) : null}
                            {!locked ? (
                              <ArrowRightIcon
                                className="h-3.5 w-3.5 shrink-0 text-ink3"
                                aria-hidden
                              />
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </dialog>
  );
}
