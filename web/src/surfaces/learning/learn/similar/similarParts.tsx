import type { ReactNode } from 'react';
import {
  Braces,
  CircleCheck,
  CircleDashed,
  GitFork,
  Route,
  Shapes,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { SimilarRelation } from '@/content/similarProblems';
import type { LearningItemState } from '@/domain/learn/completion';

/**
 * One neutral glyph per kind of kinship, the same set the Memory Rooms
 * Similar face uses, so a relation reads the same everywhere.
 */
export const RELATION_ICON: Readonly<Record<SimilarRelation, LucideIcon>> = {
  pattern: Shapes,
  technique: Wrench,
  family: GitFork,
  echo: Braces,
  curriculum: Route,
};

export type SimilarProgress = 'solved' | 'attempted' | 'todo';

export function progressOf(state: LearningItemState | undefined): SimilarProgress {
  if (!state) return 'todo';
  if (state.completed || state.mastered) return 'solved';
  return state.attempted || state.status === 'in-progress' ? 'attempted' : 'todo';
}

export const PROGRESS_LABEL: Readonly<Record<SimilarProgress, string>> = {
  solved: 'Solved',
  attempted: 'In progress',
  todo: 'Not started',
};

export function ProgressGlyph({ progress }: Readonly<{ progress: SimilarProgress }>) {
  if (progress === 'solved') return <CircleCheck aria-hidden="true" data-progress="solved" />;
  if (progress === 'attempted') {
    return <CircleDashed aria-hidden="true" data-progress="attempted" />;
  }
  return null;
}

export function SimilarNotice({
  icon: Icon,
  title,
  children,
}: Readonly<{ icon: LucideIcon; title: string; children?: ReactNode }>) {
  return (
    <div className="psim-notice" role="status">
      <span className="psim-notice__icon" aria-hidden="true">
        <Icon />
      </span>
      <h3>{title}</h3>
      {children}
    </div>
  );
}
