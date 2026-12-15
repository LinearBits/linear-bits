import {
  ArrowLeft,
  BookOpen,
  House,
  LayoutGrid,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
} from 'lucide-react';
import { AppHeaderPageBar } from '@/shell/AppHeaderContext';
import { cn } from '@/lib/utils/cn';

export function TechReaderToolbar({
  skillSelected,
  skillCount,
  categoryCount,
  filteredSkillCount,
  compactReader,
  railCollapsed,
  studyPackCount,
  onGoHome,
  onClearSelection,
  onShowIndex,
  onShowReader,
  onToggleIndex,
  onOpenStudyPack,
}: {
  skillSelected: boolean;
  skillCount: number;
  categoryCount: number;
  filteredSkillCount: number;
  compactReader: boolean;
  railCollapsed: boolean;
  studyPackCount: number;
  onGoHome: () => void;
  onClearSelection: () => void;
  onShowIndex: () => void;
  onShowReader: () => void;
  onToggleIndex: () => void;
  onOpenStudyPack: () => void;
}) {
  const IndexIcon = railCollapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <AppHeaderPageBar className="tech-page-bar">
      <div className="tech-reader-chrome">
        <button
          type="button"
          className="tech-reader-action tech-reader-action--home"
          aria-label="Back to home"
          title="Back to home"
          onClick={onGoHome}
        >
          <House className="size-4" aria-hidden />
        </button>
        <div className="tech-compact-nav" role="group" aria-label="Encyclopedia panels">
          <button
            type="button"
            aria-controls="tech-skill-index"
            aria-pressed={!compactReader}
            onClick={onShowIndex}
          >
            <List aria-hidden size={16} />
            Index
            <span className="tech-compact-nav__count">{filteredSkillCount}</span>
          </button>
          <button
            type="button"
            aria-controls="tech-skill-reader"
            aria-pressed={compactReader}
            onClick={onShowReader}
          >
            {skillSelected ? (
              <BookOpen aria-hidden size={16} />
            ) : (
              <LayoutGrid aria-hidden size={16} />
            )}
            {skillSelected ? 'Reader' : 'Overview'}
          </button>
        </div>
        <div
          className="tech-reader-controls"
          data-compact-reader={compactReader || undefined}
          role="group"
          aria-label="Reader controls"
        >
          {skillSelected ? (
            <button
              type="button"
              className="tech-reader-action"
              title="All skills"
              onClick={onClearSelection}
            >
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
              <span className="max-sm:sr-only">All skills</span>
            </button>
          ) : (
            <span className="tech-reader-controls__summary">
              {skillCount} skills · {categoryCount} categories
            </span>
          )}
          <button
            type="button"
            className="tech-reader-action tech-reader-action--wide"
            aria-controls="tech-skill-index"
            aria-expanded={!railCollapsed}
            onClick={onToggleIndex}
            title={railCollapsed ? 'Show skill tree index' : 'Expand notebook width'}
          >
            <IndexIcon className="size-4" aria-hidden />
            {railCollapsed ? 'Show index' : 'Wide view'}
          </button>
          {skillSelected && (
            <button
              type="button"
              className={cn('tech-reader-action', studyPackCount > 0 && 'is-accent-active')}
              aria-haspopup="dialog"
              title={`Study Pack (${studyPackCount})`}
              onClick={onOpenStudyPack}
            >
              <Printer className="size-4" aria-hidden />
              <span className="max-sm:sr-only">Study Pack ({studyPackCount})</span>
            </button>
          )}
        </div>
      </div>
    </AppHeaderPageBar>
  );
}
