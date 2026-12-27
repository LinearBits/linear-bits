import { useMemo, useState, type FormEvent } from 'react';
import { FolderPlusIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import {
  createStudyList,
  STUDY_LIST_COLORS,
  type StudyListColor,
  type StudyListRecord,
} from '@/store/persistence/studyLists';

export interface CustomListSource {
  id: string;
  title: string;
  itemIds: readonly string[];
}

const READY_LIST_NAMES = [
  'This week',
  'Mistakes to redo',
  'Warm-up before an interview',
  'Hard ones to revisit',
  'One-hour Sunday set',
  'Patterns I mix up',
] as const;

const EMPTY = 'empty';

/** Name a list, choose what it starts with, and create it. */
export function CustomListCreateForm({
  lists,
  plans,
  isSolved,
  onError,
}: {
  lists: readonly StudyListRecord[];
  plans: readonly CustomListSource[];
  isSolved: (itemId: string) => boolean;
  onError: (message: string | null) => void;
}) {
  const [title, setTitle] = useState('');
  const [color, setColor] = useState<StudyListColor>('blue');
  const [startFrom, setStartFrom] = useState(EMPTY);
  const [skipSolved, setSkipSolved] = useState(false);
  const [creating, setCreating] = useState(false);
  const [suggested, setSuggested] = useState('');

  const copyable = lists.filter((list) => list.itemIds.length > 0);
  const source = useMemo<CustomListSource | null>(() => {
    const [kind, ...rest] = startFrom.split(':');
    const id = rest.join(':');
    if (kind === 'list') return lists.find((list) => list.id === id) ?? null;
    if (kind === 'plan') return plans.find((plan) => plan.id === id) ?? null;
    return null;
  }, [lists, plans, startFrom]);
  const itemIds = source ? source.itemIds.filter((itemId) => !skipSolved || !isSolved(itemId)) : [];

  /** A suggested name only replaces an empty field or an earlier suggestion. */
  const suggestTitle = (next: string) => {
    if (title.trim() && title !== suggested) return;
    setTitle(next);
    setSuggested(next);
  };

  const chooseSource = (value: string) => {
    setStartFrom(value);
    const [kind, ...rest] = value.split(':');
    const id = rest.join(':');
    if (kind === 'plan') suggestTitle(plans.find((plan) => plan.id === id)?.title ?? '');
    else if (kind === 'list') {
      const list = lists.find((entry) => entry.id === id);
      suggestTitle(list ? `${list.title} (copy)`.slice(0, 80) : '');
    } else suggestTitle('');
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    onError(null);
    try {
      const created = await createStudyList({ title: trimmed, color, itemIds: [...itemIds] });
      if (!created) {
        onError('Could not create study list. Please try again.');
        return;
      }
      setTitle('');
      setSuggested('');
      setStartFrom(EMPTY);
      setSkipSolved(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleCreate(event)} className="space-y-2">
      <input
        id="custom-list-title"
        name="custom-list-title"
        type="text"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={80}
        placeholder="Graphs to redo before Friday"
        aria-label="New custom list title"
        className="w-full rounded-lg border border-edge bg-panel2 px-2.5 py-1.5 text-xs text-ink placeholder:text-ink3 outline-none focus:border-accent"
      />
      <div className="flex flex-wrap gap-1" role="group" aria-label="Ready names">
        {READY_LIST_NAMES.map((name) => (
          <button
            tabIndex={0}
            key={name}
            type="button"
            aria-pressed={title === name}
            onClick={() => {
              setTitle(name);
              setSuggested(name);
            }}
            className={cn(
              'inline-flex min-h-6 items-center rounded-full border px-2 text-start text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 pointer-coarse:min-h-11 pointer-coarse:px-3',
              title === name
                ? 'border-accent bg-accent/12 text-ink'
                : 'border-edge bg-panel text-ink2 hover:text-ink',
            )}
          >
            {name}
          </button>
        ))}
      </div>
      <label className="block space-y-1 text-xs font-medium text-ink2">
        <span>Start from</span>
        <select
          name="custom-list-start"
          value={startFrom}
          onChange={(event) => chooseSource(event.target.value)}
          className="block w-full rounded-lg border border-edge bg-panel2 px-2.5 py-1.5 text-xs text-ink outline-none focus:border-accent"
        >
          <option value={EMPTY}>An empty list</option>
          {copyable.length > 0 ? (
            <optgroup label="A copy of my list">
              {copyable.map((list) => (
                <option key={list.id} value={`list:${list.id}`}>
                  {`${list.title} (${list.itemIds.length})`}
                </option>
              ))}
            </optgroup>
          ) : null}
          {plans.length > 0 ? (
            <optgroup label="A study plan">
              {plans.map((plan) => (
                <option key={plan.id} value={`plan:${plan.id}`}>
                  {`${plan.title} (${plan.itemIds.length})`}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </label>
      {source ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink2">
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              name="custom-list-skip-solved"
              checked={skipSolved}
              onChange={(event) => setSkipSolved(event.target.checked)}
            />
            Leave out problems I solved
          </label>
          <span role="status" className="tabular-nums text-ink3">
            {itemIds.length === 1 ? '1 problem' : `${itemIds.length} problems`}
          </span>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Color">
          {STUDY_LIST_COLORS.map((swatch) => (
            <button
              tabIndex={0}
              key={swatch.id}
              type="button"
              role="radio"
              aria-checked={color === swatch.id}
              aria-label={swatch.label}
              onClick={() => setColor(swatch.id)}
              className={cn(
                'h-4 w-4 rounded-full transition',
                color === swatch.id && 'ring-2 ring-accent ring-offset-1 ring-offset-panel',
              )}
              style={{ backgroundColor: swatch.dot }}
            />
          ))}
        </div>
        <button
          tabIndex={0}
          type="submit"
          disabled={!title.trim() || creating}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-transparent bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast transition hover:opacity-90 disabled:cursor-not-allowed disabled:border-edge disabled:bg-panel2 disabled:text-ink3"
        >
          <FolderPlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Create
        </button>
      </div>
    </form>
  );
}
