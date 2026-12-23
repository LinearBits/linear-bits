import { useMemo, useState } from 'react';
import { useSyncedStudyLists } from '@/hooks/useStudyListsSync';
import { STUDY_LIST_COLORS } from '@/store/persistence/studyLists';
import { useProblemTags } from '@/store/persistence/problemTags';
import type { GalleryFacets } from '@/store/study/studioGalleryFacets';
import type { LibraryFacetCounts } from '@/store/study/studioLibraryRows';
import { RailFindBox, RailOption, RailSection } from './StudioLibraryRailPrimitives';

const PREVIEW_LIMIT = 6;
const FIND_THRESHOLD = 8;

export interface StudioLibraryDiscoveryFacetsProps {
  facets: GalleryFacets;
  counts?: LibraryFacetCounts | undefined;
  onPatch: (patch: Partial<GalleryFacets>) => void;
}

export function StudioLibraryDiscoveryFacets({
  facets,
  counts,
  onPatch,
}: StudioLibraryDiscoveryFacetsProps) {
  const [patternQuery, setPatternQuery] = useState('');
  const [allPatterns, setAllPatterns] = useState(false);
  const patternNeedle = patternQuery.trim().toLocaleLowerCase();
  const { lists: studyLists } = useSyncedStudyLists();
  const problemTagsState = useProblemTags();

  const learnerTagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const tags of Object.values(problemTagsState.items)) {
      for (const t of tags) map.set(t, (map.get(t) ?? 0) + 1);
    }
    return [...map.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [problemTagsState.items]);

  const patterns = useMemo(() => counts?.patterns ?? [], [counts]);
  const showPatterns = patterns.length > 0 || Boolean(facets.pattern);
  const patternFind = patterns.length > FIND_THRESHOLD;
  const patternSearch = patternFind ? patternNeedle : '';
  const patternList = useMemo(() => {
    const rows =
      facets.pattern &&
      !patterns.some((p) => p.label.toLocaleLowerCase() === facets.pattern!.toLocaleLowerCase())
        ? [...patterns, { label: facets.pattern, count: 0 }]
        : patterns;
    if (patternSearch) {
      return {
        shown: rows.filter((p) => p.label.toLocaleLowerCase().includes(patternSearch)),
        hidden: 0,
        total: rows.length,
      };
    }
    const preview = rows.slice(0, PREVIEW_LIMIT);
    const picked = rows.find(
      (p) => p.label.toLocaleLowerCase() === (facets.pattern ?? '').toLocaleLowerCase(),
    );
    const short = picked && !preview.includes(picked) ? [...preview, picked] : preview;
    return {
      shown: allPatterns ? rows : short,
      hidden: rows.length - short.length,
      total: rows.length,
    };
  }, [allPatterns, facets.pattern, patternSearch, patterns]);

  return (
    <>
      {counts?.access && (counts.access.free > 0 || counts.access.pro > 0) ? (
        <RailSection title="Access" glyph="filters">
          {(labelId) => (
            <div className="studio-gallery-rail__options" role="group" aria-labelledby={labelId}>
              <RailOption
                mark="solved"
                pressed={facets.access === 'free'}
                count={counts.access.free}
                onClick={() => onPatch({ access: facets.access === 'free' ? 'all' : 'free' })}
              >
                Free to practice
              </RailOption>
              <RailOption
                mark="saved"
                pressed={facets.access === 'pro'}
                count={counts.access.pro}
                onClick={() => onPatch({ access: facets.access === 'pro' ? 'all' : 'pro' })}
              >
                Pro problems
              </RailOption>
            </div>
          )}
        </RailSection>
      ) : null}

      {studyLists.length > 0 ? (
        <RailSection title="My Lists" glyph="saved">
          {(labelId) => (
            <div className="studio-gallery-rail__options" role="group" aria-labelledby={labelId}>
              {studyLists.map((list) => {
                const dot = STUDY_LIST_COLORS.find((c) => c.id === list.color)?.dot ?? '#3b82f6';
                return (
                  <RailOption
                    key={list.id}
                    mark={
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: dot }}
                        aria-hidden
                      />
                    }
                    pressed={facets.listId === list.id}
                    count={list.itemIds.length}
                    onClick={() =>
                      onPatch({
                        listId: facets.listId === list.id ? null : list.id,
                        sheet: facets.listId === list.id ? (facets.sheet ?? null) : null,
                      })
                    }
                  >
                    {list.title}
                  </RailOption>
                );
              })}
            </div>
          )}
        </RailSection>
      ) : null}

      {showPatterns ? (
        <RailSection title="Pattern" glyph="course">
          {(labelId) => (
            <>
              {patternFind ? (
                <RailFindBox value={patternQuery} onChange={setPatternQuery} label="Find pattern" />
              ) : null}
              <div className="studio-gallery-rail__options" role="group" aria-labelledby={labelId}>
                {patternList.shown.map((pat) => (
                  <RailOption
                    key={pat.label}
                    mark="todo"
                    pressed={
                      Boolean(facets.pattern) &&
                      facets.pattern!.toLocaleLowerCase() === pat.label.toLocaleLowerCase()
                    }
                    count={pat.count}
                    onClick={() =>
                      onPatch({
                        pattern:
                          facets.pattern?.toLocaleLowerCase() === pat.label.toLocaleLowerCase()
                            ? null
                            : pat.label,
                      })
                    }
                  >
                    {pat.label}
                  </RailOption>
                ))}
                {patternSearch && patternList.shown.length === 0 ? (
                  <p className="studio-gallery-rail__empty">No pattern matches</p>
                ) : null}
              </div>
              {!patternSearch && patternList.hidden > 0 ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="studio-gallery-rail__more"
                  aria-expanded={allPatterns}
                  onClick={() => setAllPatterns((value) => !value)}
                >
                  {allPatterns ? 'Show fewer' : `Show all ${patternList.total}`}
                </button>
              ) : null}
            </>
          )}
        </RailSection>
      ) : null}

      {learnerTagCounts.length > 0 ? (
        <RailSection title="My Tags" glyph="saved">
          {(labelId) => (
            <div className="studio-gallery-rail__options" role="group" aria-labelledby={labelId}>
              {learnerTagCounts.slice(0, 8).map(({ tag, count }) => (
                <RailOption
                  key={tag}
                  mark="saved"
                  pressed={facets.tag === tag}
                  count={count}
                  onClick={() => onPatch({ tag: facets.tag === tag ? null : tag })}
                >
                  #{tag}
                </RailOption>
              ))}
            </div>
          )}
        </RailSection>
      ) : null}
    </>
  );
}
