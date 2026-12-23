import { memo, useId, useMemo, useState } from 'react';
import { BookOpenTextIcon, PlusIcon } from 'lucide-react';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import type { StudyBoardApi } from './useStudyBoardDocument';
import { studyBoardViewEqual } from './studyBoardViews';
import { sortStudyProblems } from './studyBoardSelectors';
import { StudyBoardEmpty } from './StudyBoardEmpty';
import { StudyProblemCard } from './StudyProblemCard';
import { StudyProblemPicker } from './StudyProblemPicker';

type StatusFilter = 'all' | 'queued' | 'working' | 'solved';

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'queued', label: 'To do' },
  { value: 'working', label: 'Working' },
  { value: 'solved', label: 'Solved' },
];

interface StudyProblemShelfProps {
  board: StudyBoardApi;
  onDiscuss: (problemId: string) => void;
  onMakeCard: (problemId: string) => void;
}

/** Re-renders for the shelf (and the brief its suggestions read) — not for the rest of the board. */
export const StudyProblemShelf = memo(
  StudyProblemShelfView,
  studyBoardViewEqual<StudyProblemShelfProps>([
    'problems',
    'brief',
    'focusId',
    'reactor',
    'canEdit',
  ]),
);

function StudyProblemShelfView({ board, onDiscuss, onMakeCard }: StudyProblemShelfProps) {
  const collab = useCanvasCollab();
  const self = collab.self?.name || 'Teammate';
  const teammateListId = `study-teammates-${useId().replaceAll(':', '')}`;
  const teammates = [
    ...new Set(
      [collab.self?.name, ...(collab.players ?? []).map((peer) => peer.name)].filter(
        (name): name is string => !!name,
      ),
    ),
  ];
  const [showSearch, setShowSearch] = useState(!board.problems.length);
  const [filter, setFilter] = useState<StatusFilter>('all');
  // Changes only when a problem joins or leaves the shelf, so an edit to one
  // problem does not re-render every other card's related list.
  const shelfKey = board.problems.map((problem) => problem.id).join('\u0000');
  const shelfIds = useMemo(() => new Set(shelfKey ? shelfKey.split('\u0000') : []), [shelfKey]);
  const visible = useMemo(() => {
    const ordered = sortStudyProblems(board.problems);
    return filter === 'all' ? ordered : ordered.filter((problem) => problem.status === filter);
  }, [board.problems, filter]);

  return (
    <section className="study-workspace__section" aria-label="Shared problems">
      <div className="study-workspace__section-head">
        <div>
          <span>01 / Problem shelf</span>
          <h3>Work from the same prompt</h3>
        </div>
        {board.canEdit ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => setShowSearch((value) => !value)}
            aria-expanded={showSearch}
          >
            <PlusIcon size={15} /> Add
          </button>
        ) : null}
      </div>
      {board.canEdit ? (
        <StudyProblemPicker
          board={board}
          open={showSearch || !board.problems.length}
          onClose={() => setShowSearch(false)}
        />
      ) : null}
      {board.problems.length ? (
        <div className="study-problem-filters" role="group" aria-label="Filter problems by status">
          {FILTERS.map((option) => (
            <button
              tabIndex={0}
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
            >
              {option.label}
              <small aria-hidden="true">
                {option.value === 'all'
                  ? board.problems.length
                  : board.problems.filter((problem) => problem.status === option.value).length}
              </small>
            </button>
          ))}
        </div>
      ) : null}
      <datalist id={teammateListId}>
        {teammates.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {visible.length ? (
        <div className="study-problem-list">
          {visible.map((problem, index) => (
            <StudyProblemCard
              key={problem.id}
              problem={problem}
              index={index}
              board={board}
              self={self}
              teammateListId={teammateListId}
              shelfIds={shelfIds}
              onDiscuss={onDiscuss}
              onMakeCard={onMakeCard}
            />
          ))}
        </div>
      ) : board.problems.length ? (
        <p className="study-workspace__hint">No problems have this status yet.</p>
      ) : (
        <StudyBoardEmpty
          icon={BookOpenTextIcon}
          title="Start with a problem"
          body="The catalog is already here. Add a suggested prompt, or search a pattern your group can solve together."
        />
      )}
    </section>
  );
}
