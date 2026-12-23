import { BookOpenIcon, ExternalLinkIcon, FlaskConicalIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { ScratchItem } from '@/store/persistence/multiScratchStore';
import { useWorkspaceNavigation } from '@/store/workspace';
import { leaveQuickScratch } from '../drawer/leaveQuickScratch';
import './scratch-run.css';

const CHIP =
  'scratch-binding-chip inline-flex max-w-[16rem] items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium';

/**
 * Where this scratch came from: the problem (and, for code, its Run page) and the
 * lesson block. Each chip leaves Quick Scratch for that page, so the drawer never
 * covers the page the learner just asked for.
 */
export function ScratchBindingChips({
  scratch,
  runPage = false,
}: {
  scratch: ScratchItem;
  /** Offer the problem's judged Run page beside its chip (code scratches). */
  runPage?: boolean;
}) {
  const runtime = useAppRuntime();
  const { openProblem } = useWorkspaceNavigation();
  const { problemId, lesson } = scratch;
  if (!problemId && !lesson) return null;
  const go = (id: string, stage?: string) => {
    const replace = leaveQuickScratch(runtime);
    openProblem(
      id,
      stage || replace
        ? { ...(stage ? { stage } : {}), ...(replace ? { replace } : {}) }
        : undefined,
    );
  };
  return (
    <span className="scratch-binding-chips flex min-w-0 flex-wrap items-center gap-1.5">
      {lesson ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => go(lesson.lessonId)}
          className={`${CHIP} border-good/30 bg-good/10 text-good hover:bg-good/20`}
          title={`Open the lesson${lesson.blockId ? ` (block ${lesson.blockId})` : ''}`}
          data-testid="scratch-lesson-chip"
        >
          <BookOpenIcon className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">
            {lesson.lessonTitle || lesson.lessonId}
            {lesson.blockId ? <span className="text-ink3"> · {lesson.blockId}</span> : null}
          </span>
        </button>
      ) : null}
      {problemId ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => go(problemId)}
          className={`${CHIP} border-accent/30 bg-accent/10 text-accent hover:bg-accent/20`}
          title="Open associated problem"
        >
          <span className="truncate">{scratch.problemTitle || problemId}</span>
          <ExternalLinkIcon className="h-2.5 w-2.5 shrink-0" aria-hidden />
        </button>
      ) : null}
      {problemId && runPage ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => go(problemId, 'run')}
          className={`${CHIP} border-edge/70 bg-panel text-ink2 hover:border-accent hover:text-ink`}
          title="Open the problem's Run page: every example and the full graded suite"
        >
          <FlaskConicalIcon className="h-3 w-3 shrink-0" aria-hidden />
          Run page
        </button>
      ) : null}
    </span>
  );
}
