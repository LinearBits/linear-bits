import { ChevronRightIcon, LibraryIcon } from 'lucide-react';
import { catalogSegmentsForItem, type CatalogTrailSegment } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import { cn } from '@/lib/utils/cn';
import { useWorkspaceNavigation } from '@/store/workspace';
import './studio-item-crumb.css';

type StudioItemCrumbProps = {
  itemId: string;
  className?: string;
};

/** Track › Category › Topic trail so studio items show where they live. */
export function StudioItemCrumb({ itemId, className }: StudioItemCrumbProps) {
  const catalog = useLiveCatalog();
  const segments = catalogSegmentsForItem(itemId, catalog);
  const { enterBrowse } = useWorkspaceNavigation();
  if (segments.length === 0) return null;

  const path = ['Library', ...segments.map((segment) => segment.label)].join(' › ');
  const lastIndex = segments.length - 1;

  const openSegment = (segment: CatalogTrailSegment) => {
    if (segment.kind === 'track' && segment.trackId) {
      enterBrowse(segment.trackId);
      return;
    }
    if (segment.kind === 'category' && segment.trackId) {
      enterBrowse(segment.trackId, segment.categoryId ?? null);
    }
  };

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn('studio-item-crumb nodrag nowheel nopan', className)}
      title={path}
    >
      <ol className="studio-item-crumb__list">
        <li className="studio-item-crumb__item studio-item-crumb__item--root">
          <button
            tabIndex={0}
            type="button"
            onClick={() => enterBrowse()}
            className="studio-item-crumb__root"
            aria-label="Library"
            title="Library"
          >
            <LibraryIcon aria-hidden="true" />
          </button>
        </li>
        {segments.map((segment, index) => {
          const current = index === lastIndex;
          const canOpen = !current && (segment.kind === 'track' || segment.kind === 'category');
          return (
            <li
              key={`${segment.kind}-${segment.label}`}
              className={cn(
                'studio-item-crumb__item',
                current && 'studio-item-crumb__item--current',
              )}
            >
              <ChevronRightIcon
                className="studio-item-crumb__sep"
                aria-hidden="true"
                strokeWidth={2.25}
              />
              {canOpen ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => openSegment(segment)}
                  className="studio-item-crumb__part"
                >
                  {segment.label}
                </button>
              ) : (
                <span
                  className={current ? 'studio-item-crumb__current' : 'studio-item-crumb__part'}
                  aria-current={current ? 'page' : undefined}
                >
                  {segment.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
