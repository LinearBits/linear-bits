import { useMemo, useSyncExternalStore } from 'react';
import { subscribeSharedAppLocation } from '@/lib/navigation/useAppLocation';
import { useGalleryPagerSession } from '@/store/study/galleryPagerSession';
import { studioStageFromShare } from '@/store/study/studioStageCarry';
import { useCatalog } from '@/content/catalogLive';
import { useWorkspaceNavigation } from '@/store/workspace';
import { lessonHostsCatalogPagerOnBook } from '@/surfaces/learning/learn/studio/lessonBookLayout';
import { ProblemPager } from './ProblemPager';
import { resolveStudioPagerNeighbors } from '@/hooks/useProblemPager';

export interface StudioTopBarProps {
  title?: string;
}

export function StudioTopBar({ title }: StudioTopBarProps) {
  const { activeItemId } = useWorkspaceNavigation();
  const { catalog } = useCatalog();
  const pager = useMemo(
    () => resolveStudioPagerNeighbors(catalog, activeItemId),
    [catalog, activeItemId],
  );
  const activeItem = activeItemId ? catalog.getItem(activeItemId) : undefined;
  const session = useGalleryPagerSession();
  const stage = useSyncExternalStore(
    subscribeSharedAppLocation,
    studioStageFromShare,
    () => 'overview',
  );
  const practice =
    pager?.kind === 'problem' &&
    activeItemId &&
    session?.source === 'practice' &&
    session.itemIds.includes(activeItemId) &&
    stage !== 'overview'
      ? session
      : null;
  const showPager = pager?.kind !== 'problem' && !lessonHostsCatalogPagerOnBook(activeItem);
  if (!showPager && !practice) return null;

  return (
    <header
      data-surface="problem"
      className="studio-top-bar relative flex min-h-(--studio-toolbar-h) shrink-0 items-center justify-center gap-1.5 border-b border-border-default bg-surface-100 px-2 py-0.5 sm:gap-2 sm:px-2.5"
    >
      {practice?.filterDescription && (
        <span className="min-w-0 truncate text-xs font-semibold text-ink2">
          {practice.filterDescription}
        </span>
      )}
      <div className="studio-top-bar__center flex items-center justify-center">
        <ProblemPager {...(title ? { problemTitle: title } : {})} />
      </div>
    </header>
  );
}
