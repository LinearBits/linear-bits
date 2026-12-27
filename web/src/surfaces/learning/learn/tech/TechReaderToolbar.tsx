import { chordHint } from '@/lib/utils/keyboard';
import {
  ArrowLeftIcon,
  BookOpenIcon,
  FileTextIcon,
  LayoutGridIcon,
  ListIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PrinterIcon,
  SearchIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import type { ResumeSummary } from '@/platform/api/resumesApi';

export function TechReaderToolbar({
  title,
  skillSelected,
  skillCount,
  guideCount,
  filteredSkillCount,
  compactReader,
  railCollapsed,
  studyPackCount,
  resumeLensActive,
  resumeMatchCount,
  resumes,
  selectedResumeId,
  onSelectResume,
  onToggleResumeLens,
  onOpenCommandPalette,
  onClearSelection,
  onShowIndex,
  onShowReader,
  onToggleIndex,
  onOpenStudyPack,
}: {
  title: string;
  skillSelected: boolean;
  skillCount: number;
  guideCount: number;
  filteredSkillCount: number;
  compactReader: boolean;
  railCollapsed: boolean;
  studyPackCount: number;
  resumeLensActive: boolean;
  resumeMatchCount: number;
  resumes: readonly ResumeSummary[];
  selectedResumeId: string | null;
  onSelectResume: (id: string) => void;
  onToggleResumeLens: () => void;
  onOpenCommandPalette: () => void;
  onClearSelection: () => void;
  onShowIndex: () => void;
  onShowReader: () => void;
  onToggleIndex: () => void;
  onOpenStudyPack: () => void;
}) {
  const IndexIcon = railCollapsed ? PanelLeftOpenIcon : PanelLeftCloseIcon;
  return (
    <header
      className="tech-page-bar border-b border-edge bg-panel px-3 py-1"
      aria-label="Tech Encyclopedia toolbar"
    >
      <div className="tech-reader-chrome">
        {skillSelected ? (
          <button
            tabIndex={0}
            type="button"
            className="tech-reader-action"
            title="All skills"
            onClick={onClearSelection}
          >
            <ArrowLeftIcon className="size-4 rtl:rotate-180" aria-hidden />
            <span className="max-sm:sr-only">All skills</span>
          </button>
        ) : null}
        <h1
          id="tech-encyclopedia-title"
          className={cn(
            'm-0 shrink-0 text-sm font-semibold text-ink',
            skillSelected && 'max-sm:sr-only',
          )}
        >
          {title}
        </h1>
        <div className="tech-compact-nav" role="group" aria-label="Encyclopedia panels">
          <button
            tabIndex={0}
            type="button"
            aria-controls="tech-skill-index"
            aria-pressed={!compactReader}
            onClick={onShowIndex}
          >
            <ListIcon aria-hidden size={16} />
            Index
            <span className="tech-compact-nav__count">{filteredSkillCount}</span>
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-controls="tech-skill-reader"
            aria-pressed={compactReader}
            onClick={onShowReader}
          >
            {skillSelected ? (
              <BookOpenIcon aria-hidden size={16} />
            ) : (
              <LayoutGridIcon aria-hidden size={16} />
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
          {!skillSelected ? (
            <span className="tech-reader-controls__summary max-xl:hidden">
              {countLabel(skillCount, 'topic')}
              {guideCount > 0 ? `, ${countLabel(guideCount, 'study guide')}` : ''}
            </span>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="tech-cmdk-trigger"
            onClick={onOpenCommandPalette}
            aria-label={`Quick search encyclopedia (${chordHint('⌘K')})`}
          >
            <SearchIcon className="size-3.5 text-ink3" aria-hidden />
            <span className="max-sm:hidden">Search topics and questions…</span>
            <kbd className="max-md:hidden">{chordHint('⌘K')}</kbd>
          </button>
          {resumeMatchCount > 0 ? (
            <div className="flex items-center gap-1">
              <button
                tabIndex={0}
                type="button"
                aria-pressed={resumeLensActive}
                onClick={onToggleResumeLens}
                className={cn(
                  'tech-reader-action whitespace-nowrap',
                  resumeLensActive && 'is-accent-active',
                )}
                title="Filter index to skills matched on your parsed resume"
              >
                <FileTextIcon className="size-3.5" aria-hidden />
                <span className="max-md:sr-only">My Resume</span>
                <span className="font-mono text-2xs tabular-nums">({resumeMatchCount})</span>
              </button>
              {resumes.length > 1 ? (
                <select
                  aria-label="Active resume for skill overlay"
                  value={selectedResumeId ?? ''}
                  onChange={(e) => onSelectResume(e.target.value)}
                  className="tech-filter-select max-w-[140px] max-lg:hidden"
                >
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title || 'Untitled resume'}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="tech-reader-action tech-reader-action--wide"
            aria-controls="tech-skill-index"
            aria-expanded={!railCollapsed}
            onClick={onToggleIndex}
            title={railCollapsed ? 'Show skill tree index' : 'Expand workbench width'}
          >
            <IndexIcon className="size-4" aria-hidden />
            <span className="max-lg:hidden">{railCollapsed ? 'Show index' : 'Wide view'}</span>
          </button>
          <button
            tabIndex={0}
            type="button"
            className={cn('tech-reader-action', studyPackCount > 0 && 'is-accent-active')}
            aria-haspopup="dialog"
            title={`Study Pack (${studyPackCount})`}
            onClick={onOpenStudyPack}
          >
            <PrinterIcon className="size-4" aria-hidden />
            <span className="max-md:sr-only">Study Pack ({studyPackCount})</span>
          </button>
        </div>
      </div>
    </header>
  );
}
