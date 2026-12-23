import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  FlameIcon,
  LayersIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import type { Catalog } from '@/content/catalog';
import type { ProgressData } from '@/store/persistence';
import { countLabel } from '@/lib/utils/plural';
import type { FocusArea } from '../learningInsights';
import './topic-tag-cloud.css';

export type TagCategory = 'all' | 'ds' | 'algo' | 'tech' | 'weak' | 'mastered';

type TagTone = 'mastered' | 'progress' | 'weak' | 'fresh';

export interface TagCloudItem {
  id: string;
  label: string;
  category: 'ds' | 'algo' | 'tech';
  count: number;
  solved: number;
  accuracy: number;
  tone: TagTone;
  featuredProblemId?: string;
}

/** Derives personal cloud items from catalog and learner progress */
export function buildLearnerTagCloud(
  catalog: Catalog,
  progress: ProgressData,
  focusAreas: readonly FocusArea[] = [],
  canOpen: (itemId: string) => boolean = () => true,
): TagCloudItem[] {
  const tagCounts = new Map<
    string,
    { total: number; solved: number; correct: number; attempts: number; problemId?: string }
  >();
  const weakSet = new Set(focusAreas.map((fa) => fa.id.toLowerCase()));

  for (const item of catalog.items) {
    if (!item.pluginId || !item.tags || item.tags.length === 0) continue;
    const stat = progress.stats[item.id];
    const isSolved = (stat?.correct ?? 0) > 0 || stat?.runPassed;

    for (const tag of item.tags) {
      const normalized = tag.trim().toLowerCase();
      if (!normalized) continue;
      const current = tagCounts.get(normalized) ?? {
        total: 0,
        solved: 0,
        correct: 0,
        attempts: 0,
      };
      current.total += 1;
      if (isSolved) current.solved += 1;
      if (stat) {
        current.correct += stat.correct;
        current.attempts += stat.attempts;
      }
      if (!current.problemId && canOpen(item.id)) current.problemId = item.id;
      tagCounts.set(normalized, current);
    }
  }

  if (tagCounts.size === 0) return [];

  const results: TagCloudItem[] = [];
  for (const [tag, data] of tagCounts.entries()) {
    if (data.total < 2) continue; // Keep only meaningful topics
    const accuracy = data.attempts > 0 ? Math.round((data.correct / data.attempts) * 100) : 0;
    const isWeak = weakSet.has(tag) || (data.attempts >= 3 && accuracy < 60);
    const isMastered = data.solved >= data.total * 0.7 && accuracy >= 80;

    let tone: TagTone = 'fresh';
    if (isWeak) tone = 'weak';
    else if (isMastered) tone = 'mastered';
    else if (data.solved > 0) tone = 'progress';

    // Heuristic categorization
    const category: 'ds' | 'algo' | 'tech' =
      /tree|graph|heap|stack|queue|list|trie|matrix|array|hash|table/i.test(tag)
        ? 'ds'
        : /dp|dynamic|search|sort|greedy|backtrack|divide|bit/i.test(tag)
          ? 'algo'
          : 'tech';

    // Capitalize label nicely
    const label = tag
      .split(/[-_ ]+/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');

    results.push({
      id: tag,
      label,
      category,
      count: data.total,
      solved: data.solved,
      accuracy: data.attempts > 0 ? accuracy : 0,
      tone,
      ...(data.problemId !== undefined ? { featuredProblemId: data.problemId } : {}),
    });
  }

  return results.sort((a, b) => b.count - a.count).slice(0, 32);
}

export interface TopicTagCloudProps {
  items?: readonly TagCloudItem[];
  isPro?: boolean;
  onSelectTag?: (tag: TagCloudItem) => void;
  onOpenProblem?: (problemId: string) => void;
  onPersonalize?: () => void;
}

const EMPTY_ITEMS: readonly TagCloudItem[] = [];

const TAG_CATEGORIES: readonly { id: TagCategory; label: string }[] = [
  { id: 'all', label: 'All Patterns' },
  { id: 'algo', label: 'Algorithms' },
  { id: 'ds', label: 'Data Structures' },
  { id: 'tech', label: 'Techniques' },
  { id: 'weak', label: 'Weak Spots' },
  { id: 'mastered', label: 'Mastered' },
];

export function TopicTagCloud({
  items = EMPTY_ITEMS,
  isPro = false,
  onSelectTag,
  onOpenProblem,
  onPersonalize,
}: TopicTagCloudProps) {
  const [activeCategory, setActiveCategory] = useState<TagCategory>('all');
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState<TagCloudItem | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleCategoryKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIdx = TAG_CATEGORIES.findIndex((cat) => cat.id === activeCategory);
    if (currentIdx < 0) return;
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (currentIdx + 1) % TAG_CATEGORIES.length;
    else if (event.key === 'ArrowLeft')
      nextIdx = (currentIdx - 1 + TAG_CATEGORIES.length) % TAG_CATEGORIES.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = TAG_CATEGORIES.length - 1;
    if (nextIdx < 0) return;
    event.preventDefault();
    const target = TAG_CATEGORIES[nextIdx];
    if (!target) return;
    setActiveCategory(target.id);
    tabRefs.current[nextIdx]?.focus();
  };

  const minCount = useMemo(
    () => (items.length ? Math.min(...items.map((i) => i.count)) : 0),
    [items],
  );
  const maxCount = useMemo(() => Math.max(...items.map((i) => i.count), 10), [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // Category filter
      if (activeCategory === 'ds' && item.category !== 'ds') return false;
      if (activeCategory === 'algo' && item.category !== 'algo') return false;
      if (activeCategory === 'tech' && item.category !== 'tech') return false;
      if (activeCategory === 'weak' && item.tone !== 'weak') return false;
      if (activeCategory === 'mastered' && item.tone !== 'mastered') return false;

      // Search filter
      if (search.trim()) {
        const query = search.trim().toLowerCase();
        return item.label.toLowerCase().includes(query);
      }
      return true;
    });
  }, [items, activeCategory, search]);

  const handleTagClick = (item: TagCloudItem) => {
    setSelectedTag((prev) => (prev?.id === item.id ? null : item));
    onSelectTag?.(item);
  };

  return (
    <div className="topic-tag-cloud" role="region" aria-label="Pattern & Topic Word Cloud">
      <div className="topic-tag-cloud__controls">
        <div
          className="topic-tag-cloud__categories"
          role="tablist"
          aria-label="Topic cloud categories"
          onKeyDown={handleCategoryKeyDown}
        >
          {TAG_CATEGORIES.map((cat, idx) => (
            <button
              key={cat.id}
              ref={(node) => {
                tabRefs.current[idx] = node;
              }}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat.id}
              tabIndex={activeCategory === cat.id ? 0 : -1}
              data-active={activeCategory === cat.id ? 'true' : undefined}
              className="topic-tag-cloud__cat-btn"
              onClick={() => setActiveCategory(cat.id)}
            >
              {cat.id === 'weak' ? (
                <FlameIcon size={12} className="inline mr-1 text-bad" aria-hidden="true" />
              ) : null}
              {cat.id === 'mastered' ? (
                <CheckCircle2Icon size={12} className="inline mr-1 text-good" aria-hidden="true" />
              ) : null}
              {cat.label}
            </button>
          ))}
        </div>

        <div className="topic-tag-cloud__search-wrap">
          <SearchIcon size={13} className="topic-tag-cloud__search-icon" aria-hidden="true" />
          <input
            type="search"
            className="topic-tag-cloud__search-input"
            placeholder="Filter topics..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filter pattern tags"
          />
        </div>
      </div>

      {/* Cloud surface with dynamic weights & gentle floating drift */}
      <div className="topic-tag-cloud__surface">
        {filteredItems.length === 0 ? (
          <p className="text-xs text-ink3 py-6 text-center">
            {search.trim() ? (
              <>No patterns match &ldquo;{search.trim()}&rdquo; in this category.</>
            ) : (
              'No patterns in this category yet.'
            )}
          </p>
        ) : (
          filteredItems.map((item, index) => {
            // Logarithmic or linear scale between 0.88 and 1.45
            const weightRatio = (item.count - minCount) / Math.max(1, maxCount - minCount);
            const scale = (0.88 + weightRatio * 0.45).toFixed(2);

            // Pseudo-random drift offsets for organic feeling
            const driftX = ((index % 5) - 2) * 3;
            const driftY = (((index * 3) % 5) - 2) * 3;
            const driftDur = (5 + (index % 4) * 1.5).toFixed(1) + 's';
            const driftDelay = ((index * 0.4) % 3).toFixed(1) + 's';

            const isSelected = selectedTag?.id === item.id;

            return (
              <button
                tabIndex={0}
                key={item.id}
                type="button"
                className="topic-tag-cloud__tag"
                data-tone={item.tone}
                data-selected={isSelected ? 'true' : undefined}
                style={
                  {
                    '--tag-scale': scale,
                    '--drift-x': `${driftX}px`,
                    '--drift-y': `${driftY}px`,
                    '--drift-dur': driftDur,
                    '--drift-delay': driftDelay,
                  } as CSSProperties
                }
                onClick={() => handleTagClick(item)}
                aria-pressed={isSelected}
                aria-label={`${item.label}, ${countLabel(item.count, 'problem')}, ${item.solved} solved, tone ${item.tone}`}
              >
                <span className="topic-tag-cloud__tag-dot" aria-hidden="true" />
                <span>{item.label}</span>
                <span className="topic-tag-cloud__tag-count">{item.count}</span>
              </button>
            );
          })
        )}
      </div>

      {/* Inspector Details on tag selection */}
      {selectedTag ? (
        <div className="topic-tag-cloud__details" role="status" aria-live="polite">
          <div className="topic-tag-cloud__details-main">
            <span className="topic-tag-cloud__details-title">{selectedTag.label}</span>
            <div className="topic-tag-cloud__details-meta">
              <span className="topic-tag-cloud__details-pill">
                <LayersIcon size={12} className="text-ink3" aria-hidden="true" />
                {countLabel(selectedTag.count, 'problem')}
              </span>
              <span className="topic-tag-cloud__details-pill">
                Solved: <strong>{selectedTag.solved}</strong> / {selectedTag.count}
              </span>
              {selectedTag.accuracy > 0 ? (
                <span className="topic-tag-cloud__details-pill">
                  Accuracy: <strong>{selectedTag.accuracy}%</strong>
                </span>
              ) : null}
            </div>
          </div>

          <div className="topic-tag-cloud__details-actions">
            {selectedTag.featuredProblemId && onOpenProblem ? (
              <button
                tabIndex={0}
                type="button"
                className="topic-tag-cloud__action-btn topic-tag-cloud__action-btn--primary"
                onClick={() => onOpenProblem(selectedTag.featuredProblemId!)}
              >
                Practice pattern
                <ArrowRightIcon size={13} aria-hidden="true" />
              </button>
            ) : !isPro && onPersonalize ? (
              <button
                tabIndex={0}
                type="button"
                className="topic-tag-cloud__action-btn topic-tag-cloud__action-btn--primary"
                onClick={onPersonalize}
              >
                <SparklesIcon size={12} aria-hidden="true" />
                Unlock with Pro
              </button>
            ) : null}

            <button
              tabIndex={0}
              type="button"
              className="topic-tag-cloud__action-btn topic-tag-cloud__action-btn--ghost"
              onClick={() => setSelectedTag(null)}
              aria-label="Close tag details"
            >
              <XIcon size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
