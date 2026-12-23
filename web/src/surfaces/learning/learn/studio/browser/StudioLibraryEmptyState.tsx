import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { describeGalleryExclusion, type GalleryFacets } from '@/store/study/studioGalleryFacets';

export function StudioLibraryEmptyState({
  facets,
  query,
  onClearFilters,
}: {
  facets: GalleryFacets;
  query: string | undefined;
  onClearFilters: (() => void) | undefined;
}) {
  return (
    <div className="studio-library-empty" data-testid="studio-library-empty">
      {query ? (
        <p
          className={cn(
            'max-w-full text-center font-semibold text-ink wrap-anywhere',
            chromeText.sm,
          )}
        >
          No results for “{query}”
        </p>
      ) : null}
      <p className={cn('text-center text-ink3', chromeText.sm)}>
        {query ? 'Try another search or clear your filters.' : describeGalleryExclusion(facets)}
      </p>
      {onClearFilters ? (
        <button
          tabIndex={0}
          type="button"
          className="studio-gallery-facet"
          onClick={onClearFilters}
        >
          Clear filters
        </button>
      ) : null}
    </div>
  );
}
