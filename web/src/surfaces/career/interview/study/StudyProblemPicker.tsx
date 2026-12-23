import { useMemo, useState } from 'react';
import { PlusIcon, SearchIcon, SparklesIcon, XIcon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Item } from '@/content/types';
import type { StudyBoardApi } from './useStudyBoardDocument';
import {
  catalogStudyProblems,
  searchStudyProblems,
  studyProblemBlurb,
  studyProblemTags,
  suggestStudyProblems,
  type StudyDifficultyFilter,
} from './studyCatalog';
import { isImeComposing } from '@/lib/utils/keyboard';

const DIFFICULTY: { value: StudyDifficultyFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'Easy', label: 'Easy' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Hard', label: 'Hard' },
];

export function StudyProblemPicker({
  board,
  open,
  onClose,
}: {
  board: StudyBoardApi;
  open: boolean;
  onClose: () => void;
}) {
  const catalog = useLiveCatalog();
  const items = useMemo(() => catalogStudyProblems(catalog), [catalog]);
  const sharedIds = useMemo(
    () => new Set(board.problems.map((problem) => problem.id)),
    [board.problems],
  );
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<StudyDifficultyFilter>('all');
  const [tag, setTag] = useState('');
  const tags = useMemo(() => studyProblemTags(items), [items]);
  const browsing = query.trim().length >= 1 || difficulty !== 'all' || !!tag;
  const matches = useMemo(
    () =>
      searchStudyProblems(items, query, {
        exclude: sharedIds,
        difficulty,
        tag,
        limit: browsing ? 10 : 0,
      }),
    [browsing, difficulty, items, query, sharedIds, tag],
  );
  const suggestions = useMemo(
    () =>
      browsing
        ? []
        : suggestStudyProblems(items, { exclude: sharedIds, brief: board.brief, limit: 5 }),
    [board.brief, browsing, items, sharedIds],
  );
  const rows = browsing ? matches : suggestions;

  const add = (item: Item) => {
    board.addProblem({
      id: item.id,
      title: item.title,
      difficulty: item.difficulty ?? 'Problem',
    });
    setQuery('');
  };

  if (!open && board.problems.length) return null;

  return (
    <div className="study-picker" aria-label="Find a problem to share">
      <div className="study-problem-search">
        <SearchIcon size={16} />
        <input
          autoFocus={open}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !isImeComposing(event) && rows[0]) add(rows[0]);
          }}
          placeholder="Search the catalog, or pick a pattern"
          aria-label="Find a problem to share"
        />
        {open && board.problems.length ? (
          <button tabIndex={0} type="button" onClick={onClose} aria-label="Close problem search">
            <XIcon size={15} />
          </button>
        ) : null}
      </div>
      <div className="study-picker__filters" role="group" aria-label="Filter catalog problems">
        {DIFFICULTY.map((option) => (
          <button
            tabIndex={0}
            key={option.value}
            type="button"
            aria-pressed={difficulty === option.value}
            onClick={() => setDifficulty(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {tags.length ? (
        <div className="study-picker__tags" role="group" aria-label="Filter by pattern">
          {tags.map((value) => (
            <button
              tabIndex={0}
              key={value}
              type="button"
              aria-pressed={tag === value}
              onClick={() => setTag((current) => (current === value ? '' : value))}
            >
              {value}
            </button>
          ))}
        </div>
      ) : null}
      {rows.length ? (
        <div
          className="study-problem-results"
          aria-label={browsing ? 'Matching problems' : 'Suggested problems'}
        >
          <p className="study-picker__label">
            {browsing ? (
              'From the catalog'
            ) : (
              <>
                <SparklesIcon size={12} /> Suggested for this room
              </>
            )}
          </p>
          {rows.map((item) => (
            <button tabIndex={0} key={item.id} type="button" onClick={() => add(item)}>
              <span>
                <strong>{item.title}</strong>
                <small>
                  {[item.difficulty || 'Problem', item.tags.slice(0, 2).join(' · ')]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
                <em>{studyProblemBlurb(item)}</em>
              </span>
              <PlusIcon size={16} />
            </button>
          ))}
        </div>
      ) : browsing ? (
        <p className="study-workspace__hint">No matching problems in the catalog.</p>
      ) : items.length ? (
        <p className="study-workspace__hint">
          Every matching catalog problem is already on the shelf.
        </p>
      ) : (
        <p className="study-workspace__hint">The problem catalog is still loading.</p>
      )}
    </div>
  );
}
