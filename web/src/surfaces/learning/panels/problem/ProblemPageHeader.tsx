import { BookmarkIcon, BookmarkCheckIcon, GraduationCapIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { browseBreadcrumbForItem } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import { getCategoryById, getTrackById } from '@/content/taxonomy';
import { useWorkspaceNavigation } from '@/store/workspace';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { toggleBookmark, useIsBookmarked } from '@/store/persistence/bookmarks';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pageTitle } from '@/lib/seo';
import { microCodingLogo } from '@/content/microCodingLogos';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { trackColor } from '@/surfaces/learning/browse/trackColors';
import { Btn, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { ProblemTagsButton } from '@/surfaces/learning/learn/marks/ProblemTagsButton';
import { OpenProblemCanvasLink } from '@/surfaces/learning/panels/problem/OpenProblemCanvasLink';
import {
  problemSaveLabel,
  useBookmarkAccountPending,
} from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
import { ProblemSimilarButton } from '@/surfaces/learning/learn/similar/ProblemSimilarButton';
import { ScribbleExplainerButton } from '@/surfaces/learning/learn/studio/notebook/scribble/ScribbleExplainerButton';
import { glyphFor } from '@/content/problemShape';
import { ProblemGameDojoLauncher } from '@/surfaces/learning/learn/problems/ProblemRecallDojo';
import { HeaderBadge, ProblemSurfaceBar } from '@/surfaces/learning/learn/studio/ProblemSurfaceBar';

export function ProblemPageHeader() {
  const { item } = useCanvasStatic();
  const { activeTrackId, activeCategoryId, backToBrowse, setMode } = useWorkspaceNavigation();
  const isMobile = useIsMobile();
  const bookmarkPending = useBookmarkAccountPending();
  const saved = useIsBookmarked(item.id) && !bookmarkPending;
  const saveLabel = bookmarkPending ? 'Sign in to save this problem' : problemSaveLabel(saved);
  const marksOn = useFeatureFlag('problem_marks');
  const studyCanvasOn = useFeatureFlag('study_canvas');

  useDocumentTitle(pageTitle(`${item.title} · Studio`));

  useCollabSurfaceRegistration({
    surface: 'problem',
    title: item.title,
    url:
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : `/learn/studio?item=${encodeURIComponent(item.id)}`,
    itemId: item.id,
    onAddToBoard: () => navigateToAppUrl(`/interview?canvas=${encodeURIComponent(item.id)}`),
    addToBoardLabel: 'Open Study Canvas',
  });

  // Subscribe so the breadcrumb re-renders when the API catalog lands.
  const derived = browseBreadcrumbForItem(item.id, useLiveCatalog());
  const trackId = activeTrackId ?? derived.track?.id ?? null;
  const categoryId = activeCategoryId ?? derived.category?.id ?? null;
  const track = trackId ? getTrackById(trackId) : undefined;
  const category = categoryId ? getCategoryById(categoryId) : undefined;
  const color = trackId ? trackColor(trackId) : null;
  const LanguageLogo = microCodingLogo(trackId ?? undefined);
  const Icon = courseIcon(category?.icon ?? track?.icon);

  return (
    <>
      <h1 className="sr-only">{item.title}</h1>
      <ProblemSurfaceBar
        onBack={trackId || categoryId ? backToBrowse : undefined}
        backTitle="Back to category"
        badge={
          LanguageLogo ? (
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center" aria-hidden>
              <LanguageLogo className="h-6 w-6" />
            </span>
          ) : color ? (
            <HeaderBadge gradient={color} icon={<Icon strokeWidth={1.6} />} />
          ) : undefined
        }
        actions={
          <div className="flex shrink-0 items-center gap-1">
            {marksOn ? (
              <Tooltip label={saveLabel} side="bottom">
                <Btn
                  variant={saved ? 'primary' : 'ghost'}
                  size="sm"
                  icon={
                    saved ? (
                      <BookmarkCheckIcon className="h-3.5 w-3.5" />
                    ) : (
                      <BookmarkIcon className="h-3.5 w-3.5" />
                    )
                  }
                  aria-pressed={saved}
                  aria-label={saveLabel}
                  onClick={() => {
                    if (!bookmarkPending) toggleBookmark(item.id);
                  }}
                >
                  {!isMobile && (saved ? 'Saved' : 'Save')}
                </Btn>
              </Tooltip>
            ) : null}
            <ProblemTagsButton itemId={item.id} />
            <OrbitButton
              entityType="item"
              entityId={item.id}
              title={item.title}
              nucleusGlyph={() => glyphFor(item)}
            />
            <ProblemSimilarButton item={item} />
            <ScribbleExplainerButton item={item} variant="tool" />
            <ProblemGameDojoLauncher item={item} iconOnly className="shrink-0" />
            <Btn
              variant="ghost"
              size="sm"
              icon={<GraduationCapIcon className="h-3.5 w-3.5" />}
              // The phone drops the label, which left an unnamed icon button.
              aria-label="Learn"
              onClick={() => setMode('learn')}
            >
              {!isMobile && 'Learn'}
            </Btn>
            {studyCanvasOn ? (
              <Tooltip label="Your study canvas for this problem (new tab)">
                <OpenProblemCanvasLink itemId={item.id} variant="masthead" showLabel={!isMobile} />
              </Tooltip>
            ) : null}
          </div>
        }
      />
    </>
  );
}
