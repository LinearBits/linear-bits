import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  BookOpenTextIcon,
  FilmIcon,
  PencilLineIcon,
  PuzzleIcon,
  WaypointsIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { useLiveCatalog } from '@/content/catalogStore';
import { getDojoGame } from '@/content/dojo/dojoRegistry';
import { hasMemoryRoomSpecIdentity } from '@/content/memoryRoomSpecIdentities';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { cn } from '@/lib/utils/cn';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { useToast } from '@/shell/ToastProvider';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { OpenDojoButton } from '@/surfaces/learning/dojo/ui/OpenDojoButton';
import { ProblemMemoryRoomButtonSlot } from '@/components/shared/surfaceSlots';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { lessonAnimationSpec, lessonDoodleSpec, type LessonBookExtras } from '../lessonBookExtras';
import type { ScribbleSpec } from '../scribble/spec/scribbleSpec';
import './lesson-book.css';

const LessonDoodleDialog = lazy(() => import('./LessonDoodleDialog'));

type ChipTone = 'blue' | 'orange' | 'green' | 'purple' | 'pink';

/**
 * Icon plus a word, like the problem masthead's study chips. The word is part
 * of the hit target: a click anywhere on the chip runs the inner control. A
 * chip whose control renders nothing (no room, no game) hides itself in CSS.
 */
function StudyChip({
  tone,
  label,
  children,
}: {
  tone: ChipTone;
  label: string;
  children: ReactNode;
}) {
  const control = (host: HTMLElement) =>
    host.querySelector<HTMLButtonElement | HTMLAnchorElement>('button, a[href]');
  const keepDismissInside = (event: PointerEvent<HTMLDivElement>) => {
    const inner = control(event.currentTarget);
    if (!inner || inner.contains(event.target as Node)) return;
    event.stopPropagation();
  };
  const forward = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, [role="menu"], [role="menuitem"], [role="dialog"]')) return;
    const inner = control(event.currentTarget);
    if (!inner || inner.matches(':disabled')) return;
    inner.click();
  };
  return (
    <div
      className="nb-lesson-study__chip nodrag nowheel"
      data-tone={tone}
      onPointerDown={keepDismissInside}
      onClick={forward}
    >
      {children}
      <span className="nb-lesson-study__label" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}

function DoodleChipButton({
  spec,
  autoPlay,
  label,
  icon,
}: {
  spec: ScribbleSpec;
  autoPlay: boolean;
  label: string;
  icon: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // Animate plays on open, unless the learner asked for less motion.
  const reducedMotion = useReducedMotion();
  const toast = useToast();
  const warm = () => void import('./LessonDoodleDialog').catch(() => undefined);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Tooltip label={label} side="bottom" disabled={open}>
        <button
          tabIndex={0}
          type="button"
          className="nb-lesson-study__control"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          onPointerEnter={warm}
          onFocus={warm}
          onClick={(event) => {
            event.stopPropagation();
            setOpen(true);
          }}
        >
          {icon}
        </button>
      </Tooltip>
      {open ? (
        <ErrorBoundary
          label="lesson-doodle-dialog"
          fallback={<DoodleFailed onClose={close} toast={toast} />}
        >
          <Suspense fallback={null}>
            <LessonDoodleDialog spec={spec} autoPlay={autoPlay && !reducedMotion} onClose={close} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </>
  );
}

/** A drawing that fails to render closes again with a note, never taking the lesson down. */
function DoodleFailed({
  onClose,
  toast,
}: {
  onClose: () => void;
  toast: ReturnType<typeof useToast>;
}) {
  useEffect(() => {
    toast.push("Couldn't draw this lesson's doodles.", 'error');
    onClose();
  }, [onClose, toast]);
  return null;
}

/** Similar: the lesson's related lessons and problems, opened in place. */
function SimilarChipButton({ ids, title }: { ids: readonly string[]; title: string }) {
  const navigation = useOptionalWorkspaceNavigation();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const hostRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // The live catalog can land after the lesson paints; re-read titles when it does.
  const live = useLiveCatalog();
  const entries = useMemo(
    () =>
      ids.flatMap((id) => {
        const item = live.getItem(id);
        return item ? [{ id, title: item.title, kind: item.kind }] : [];
      }),
    [ids, live],
  );
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: globalThis.PointerEvent) => {
      if (!hostRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  if (!entries.length || !navigation) return null;
  return (
    <div ref={hostRef} className="nb-lesson-study__similar">
      <Tooltip label="Similar lessons and problems" side="bottom" disabled={open}>
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          className="nb-lesson-study__control"
          aria-label={`Lessons and problems similar to ${title}`}
          aria-expanded={open}
          aria-controls={listId}
          onClick={(event) => {
            event.stopPropagation();
            setOpen((value) => !value);
          }}
        >
          <WaypointsIcon aria-hidden="true" />
        </button>
      </Tooltip>
      {open ? (
        <ul id={listId} className="nb-lesson-study__menu" aria-label="Similar">
          {entries.map((entry) => (
            <li key={entry.id}>
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigation.openProblem(entry.id);
                }}
              >
                {entry.kind === 'reading' ? (
                  <BookOpenTextIcon aria-hidden="true" />
                ) : (
                  <PuzzleIcon aria-hidden="true" />
                )}
                <span>{entry.title}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * The problem book's study row for a lesson: Animate, Memory Room, Games,
 * Similar, Doodles. Each chip shows only when the lesson has one.
 */
export function LessonStudyRow({
  lessonId,
  title,
  extras,
  tags,
  extra,
  className,
}: {
  lessonId: string;
  title: string;
  extras: LessonBookExtras;
  /** Lesson tags: when the lesson names no game, the first tag that maps to a Dojo opens it. */
  tags?: readonly string[];
  /** Lesson-family chips (e.g. a pattern's memory scene) after the standard ones. */
  extra?: ReactNode;
  className?: string;
}) {
  const doodlesOn = useFeatureFlag('scribble_explainers');
  const animation = useMemo(
    () => (extras.animation ? lessonAnimationSpec(lessonId, title, extras.animation) : null),
    [extras.animation, lessonId, title],
  );
  const doodles = useMemo(
    () => (extras.doodles ? lessonDoodleSpec(lessonId, extras.doodles) : null),
    [extras.doodles, lessonId],
  );
  const hasAuthoredMemoryRoom = hasMemoryRoomSpecIdentity(canonicalItemId(lessonId), lessonId);
  return (
    <div className={cn('nb-lesson-study', className)} role="group" aria-label={`Study ${title}`}>
      {animation && doodlesOn ? (
        <StudyChip tone="blue" label="Animate">
          <DoodleChipButton
            spec={animation}
            autoPlay
            label={`Animate ${title}`}
            icon={<FilmIcon aria-hidden="true" />}
          />
        </StudyChip>
      ) : null}
      <StudyChip tone="orange" label="Memory Room">
        {hasAuthoredMemoryRoom ? (
          <ProblemMemoryRoomButtonSlot
            itemId={lessonId}
            label={title}
            className="lesson-book-masthead__scene nb-lesson-study__room shrink-0"
          />
        ) : null}
      </StudyChip>
      <StudyChip tone="green" label="Games">
        <OpenDojoButton
          patternId={lessonId}
          {...(tags?.length ? { patternRefs: tags } : {})}
          {...(extras.game && getDojoGame(extras.game) ? { gameId: extras.game } : {})}
          iconOnly
          className="nb-lesson-study__dojo shrink-0"
        />
      </StudyChip>
      {extras.similar?.length ? (
        <StudyChip tone="purple" label="Similar">
          <SimilarChipButton ids={extras.similar} title={title} />
        </StudyChip>
      ) : null}
      {doodles && doodlesOn ? (
        <StudyChip tone="pink" label="Doodles">
          <DoodleChipButton
            spec={doodles}
            autoPlay={false}
            label={`Explain ${title} with doodles`}
            icon={<PencilLineIcon aria-hidden="true" />}
          />
        </StudyChip>
      ) : null}
      {extra}
    </div>
  );
}
