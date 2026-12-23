/**
 * "From the app" results: type to find any problem, room, lesson, course,
 * article, scene, skill, game, term or plan, then click or drag it onto the
 * board as a native card. Used by the library drawer's From the app tab and
 * under the components palette's own search.
 */
import { useEffect, useState, type DragEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  BookOpenTextIcon,
  DoorOpenIcon,
  FilmIcon,
  SlidersHorizontalIcon,
  type LucideIcon,
} from 'lucide-react';
import { useAuthOptional } from '@/platform/session/authContext';
import { canOpenYouTubeStudio } from '@/lib/adminAccess';
import type { IdeaNotePreset } from './ideaBoardDocument';
import {
  appEntityAdapter,
  presetForEntityRef,
  searchAppEntities,
  type AppSearchHit,
} from './appEntities/appEntityRegistry';

const SEARCH_DELAY_MS = 140;

function hitIcon(hit: AppSearchHit): LucideIcon {
  if (hit.ref.kind === 'problem') return BookOpenTextIcon;
  if (hit.ref.kind === 'room') return DoorOpenIcon;
  if (hit.ref.kind === 'animation') return FilmIcon;
  if (hit.ref.kind === 'simulator') return SlidersHorizontalIcon;
  if (hit.ref.kind === 'app') return appEntityAdapter(hit.ref.type)?.icon ?? BookOpenTextIcon;
  return BookOpenTextIcon;
}

/** Debounced cross-app search; stale answers never replace a newer query's. */
function useAppEntitySearch(
  query: string,
  limit = 16,
  includeArticles = false,
): { hits: AppSearchHit[]; searching: boolean } {
  const runtime = useAppRuntime();
  const trimmed = query.trim();
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    if (!trimmed) {
      setDebounced('');
      return;
    }
    const timer = window.setTimeout(() => setDebounced(trimmed), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [trimmed]);
  const searchQuery = useQuery<AppSearchHit[]>(
    {
      queryKey: ['idea-app-entity-search', debounced, limit, includeArticles],
      enabled: Boolean(trimmed && debounced),
      staleTime: 0,
      placeholderData: (previous) => previous,
      queryFn: async () => {
        try {
          return await searchAppEntities(debounced, limit, { includeArticles });
        } catch {
          // A failed search answers empty instead of leaving "Searching…" up for good.
          return [];
        }
      },
    },
    runtime.queryClient,
  );
  if (!trimmed) return { hits: [], searching: false };
  // The last answer stays up while the next one is on its way (no flicker per keystroke).
  return {
    hits: searchQuery.data ?? [],
    searching: debounced !== trimmed || searchQuery.isFetching,
  };
}

/** The drop payload the board's stage already accepts (`type: 'note'`). */
function dragPreset(event: DragEvent<HTMLElement>, preset: IdeaNotePreset, title: string): void {
  const payload: Record<string, unknown> = { type: 'note' };
  for (const [key, value] of Object.entries(preset)) {
    if (value !== undefined) payload[key] = value;
  }
  event.dataTransfer.setData('application/json', JSON.stringify(payload));
  event.dataTransfer.setData('text/plain', title);
  event.dataTransfer.effectAllowed = 'copyMove';
}

export function IdeaAppEntityResults({
  query,
  onChoose,
  canEdit = true,
  limit,
  className = 'idea-board__drawer-list',
  emptyHint,
}: {
  query: string;
  onChoose: (preset: IdeaNotePreset) => void;
  canEdit?: boolean;
  limit?: number;
  className?: string;
  emptyHint?: string | null;
}) {
  const auth = useAuthOptional();
  const includeArticles = Boolean(
    auth &&
    !auth.loading &&
    !auth.authUnavailable &&
    !auth.isAnonymous &&
    !auth.impersonating &&
    canOpenYouTubeStudio(auth.profile),
  );
  const { hits, searching } = useAppEntitySearch(query, limit, includeArticles);
  const visibleHits = includeArticles
    ? hits
    : hits.filter((hit) => hit.ref.kind !== 'app' || hit.ref.type !== 'article');
  const trimmed = query.trim();
  const hint =
    emptyHint === undefined
      ? `Type to search lessons, courses, ${includeArticles ? 'articles, ' : ''}scenes, skills, games and plans.`
      : emptyHint;
  return (
    <div
      className={className}
      data-testid="idea-app-results"
      aria-live="polite"
      aria-busy={searching || undefined}
    >
      {visibleHits.map((hit) => {
        const preset = presetForEntityRef(hit.ref);
        if (!preset) return null;
        const Icon = hitIcon(hit);
        return (
          <div
            key={`${hit.label}:${hit.id}`}
            className="idea-board__drawer-item"
            draggable={canEdit}
            onDragStart={(event) => dragPreset(event, preset, hit.title)}
          >
            <button
              tabIndex={!canEdit ? -1 : 0}
              type="button"
              className="idea-board__drawer-item-main"
              disabled={!canEdit}
              onClick={() => onChoose(preset)}
            >
              <Icon size={16} aria-hidden />
              <span>
                <strong>{hit.title}</strong>
                <small>{[hit.label, hit.detail].filter(Boolean).join(' · ')}</small>
              </span>
            </button>
          </div>
        );
      })}
      {!trimmed && hint ? <p>{hint}</p> : null}
      {trimmed && searching && !visibleHits.length ? <p>Searching the app…</p> : null}
      {trimmed && !searching && !visibleHits.length ? (
        <p>Nothing in the app matches “{trimmed}”.</p>
      ) : null}
    </div>
  );
}
