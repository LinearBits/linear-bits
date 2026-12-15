import { lazy, Suspense } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { breadcrumbNode, learningResourceNode, webPageNode } from '@/lib/seo';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { ensureLearnStudioCssLoaded } from '@/styles/ensureWorkspaceCss';
import './scene-book.css';

void ensureLearnStudioCssLoaded();

const SceneBookContent = lazy(() =>
  import('./SceneBookContent').then((m) => ({ default: m.SceneBookContent })),
);

function SceneBookChunkFallback() {
  return (
    <div
      className="scene-book-page__loading flex-1 min-h-0"
      data-testid="scene-book-chunk-loading"
      aria-hidden="true"
    />
  );
}

/** Scene Book route shell — open to every visitor; the `scenes` flag is the kill switch. */
export function SceneBookPage() {
  useSeoRoute('learn-scenes', ({ origin, route }) => [
    webPageNode(origin, {
      path: route.path,
      name: route.title,
      description: route.description,
      breadcrumb: [{ name: 'Scene Book', path: route.path }],
    }),
    breadcrumbNode(origin, route.path, [{ name: 'Scene Book', path: route.path }]),
    learningResourceNode(origin, {
      path: route.path,
      name: 'Scene Book',
      description: route.description,
      teaches: 'Data structure and algorithm memory scenes, invariant contracts, and cost pegs',
      accessibleForFree: true,
    }),
  ]);
  // Content publishes the open spread's title once it mounts; this covers the
  // loading shell so the strip still has a stable label.
  useAppHeader({ title: 'Scene Book' });
  return (
    <div className="scene-book-page flex h-full min-h-0 w-full flex-col bg-bg">
      <Suspense fallback={<SceneBookChunkFallback />}>
        <SceneBookContent />
      </Suspense>
    </div>
  );
}
