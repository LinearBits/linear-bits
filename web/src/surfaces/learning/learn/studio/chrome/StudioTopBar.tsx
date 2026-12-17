import { useMemo } from 'react';
import { useCatalog } from '@/content/catalogLive';
import { useWorkspaceNavigation } from '@/store/workspace';
import { lessonHostsCatalogPagerOnBook } from '@/surfaces/learning/learn/studio/lessonBookLayout';
import { ProblemPager } from './ProblemPager';
import { resolveStudioPagerNeighbors } from '@/hooks/useProblemPager';

export interface StudioTopBarProps {
  title?: string;
}

/**
 * Contextual sub-bar shown only while a classic (non-book) lesson is focused
 * and needs the catalog pager. Book-page lessons and problems host the pager
 * on the masthead binding. Brand, product nav, auth, and View live in AppHeader.
 */
export function StudioTopBar({ title }: StudioTopBarProps) {
  const { activeItemId } = useWorkspaceNavigation();
  const { catalog } = useCatalog();
  const pager = useMemo(
    () => resolveStudioPagerNeighbors(catalog, activeItemId),
    [catalog, activeItemId],
  );
  const activeItem = activeItemId ? catalog.getItem(activeItemId) : undefined;
  // Problems + book-page lessons host the catalog pager on the book masthead.
  const showPager = pager?.kind !== 'problem' && !lessonHostsCatalogPagerOnBook(activeItem);
  if (!showPager) return null;

  return (
    <header
      data-surface="problem"
      className="studio-top-bar relative flex min-h-(--studio-toolbar-h) shrink-0 items-center justify-center gap-1.5 border-b border-border-default bg-surface-100 px-2 py-0.5 sm:gap-2 sm:px-2.5"
    >
      <div className="studio-top-bar__center flex items-center justify-center">
        <ProblemPager {...(title ? { problemTitle: title } : {})} />
      </div>
    </header>
  );
}
