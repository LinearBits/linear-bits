import { useEffect, useMemo, useState } from 'react';
import { PlusIcon } from 'lucide-react';
import { MlBadge } from '@linearbits/design/components/MlBadge';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  AUTOTAG_TOP_K,
  autotagDocument,
  pickAutotagTags,
  splitTagList,
} from '@/lib/content/autotag';
import { fetchMlTool } from '@/platform/api/mlApi';

const SETTLE_MS = 800;
const LIMIT = 3;

/**
 * Topic-tag suggestions for the problem authoring form, read by the autotag
 * model from the draft's title and prose. One request per settled draft (the
 * text is debounced, whitespace-only edits fold away, short drafts never ask,
 * and `quietPredict` caches by payload). Advisory only: a chip appends its tag
 * to the comma-separated field, which the author still saves. Renders nothing
 * while loading, for a view-only operator, or whenever the model is off — an
 * untrained autotag answers `available:false`, which `quietPredict` turns into
 * a back-off for this module alone.
 */
export function MlTagSuggestions({
  title,
  body,
  tags,
  disabled = false,
  onAdd,
}: {
  title: string;
  /** Prose fields in reading order (summary, narrative, gist). */
  body: readonly string[];
  /** The comma-separated tags field as typed. */
  tags: string;
  disabled?: boolean;
  onAdd: (tag: string) => void;
}) {
  const bodyKey = body.join('\u0001');
  const doc = useMemo(() => autotagDocument(title, bodyKey.split('\u0001')), [title, bodyKey]);
  const key = doc ? JSON.stringify(doc) : '';
  const settledKey = useDebouncedValue(key, SETTLE_MS);
  // The last settled answer stays up while the next edit settles.
  const [answer, setAnswer] = useState<unknown>(null);

  useEffect(() => {
    if (disabled || !settledKey) return;
    let current = true;
    const settledDoc = JSON.parse(settledKey) as { text: string; title?: string; body?: string };
    void fetchMlTool('autotag', { ...settledDoc, top_k: AUTOTAG_TOP_K }).then((res) => {
      if (current) setAnswer(res.available ? res.result : null);
    });
    return () => {
      current = false;
    };
  }, [disabled, settledKey]);

  const picks = useMemo(
    () => (key ? pickAutotagTags(answer, { exclude: splitTagList(tags), limit: LIMIT }) : []),
    [answer, key, tags],
  );
  if (disabled || picks.length === 0) return null;

  return (
    <div
      className="-mt-1.5 flex flex-wrap items-center gap-1.5 sm:col-span-2"
      role="group"
      aria-label="Suggested tags"
    >
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink3">
        <MlBadge title="Tags suggested by a LinearBits machine-learning model" /> Suggested
      </span>
      {picks.map((tag) => (
        <button
          tabIndex={0}
          key={tag}
          type="button"
          className="inline-flex min-h-6 items-center gap-1 rounded-full border border-dashed border-edge px-2 text-[11px] font-medium text-ink2 transition hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
          aria-label={`Add suggested tag ${tag}`}
          onClick={() => onAdd(tag)}
        >
          <PlusIcon className="h-3 w-3" aria-hidden="true" />
          {tag}
        </button>
      ))}
    </div>
  );
}
