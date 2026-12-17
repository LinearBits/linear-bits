import { lazy, Suspense } from 'react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pageTitle } from '@/lib/seo';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { LearnClusterBar } from '@/components/shared/LearnClusterScaffold';
import { RouteFallback } from '@/shell/RouteFallback';
import { ensureLearnStudioCssLoaded } from '@/styles/ensureWorkspaceCss';
import './my-scratch-page.css';

// The reused NotesLibraryPanel (and the marks buttons' popovers) dress in hub
// chrome classes (`.learning-command__panel` etc.) that only learn-studio.css
// defines; a route outside the Workspace graph has to ask for it explicitly.
void ensureLearnStudioCssLoaded();

/**
 * `/learn/scratch` — My Scratch, the learner's personal scratch pad.
 *
 * One place for everything the learner has marked as theirs: a free-form
 * scratch note, bookmarked problems, their own tags, and the notes library.
 * All of it is account-synced learner state; the route mounts behind
 * `sync: true` so guest migration lands before anything is counted.
 */
const ScratchPadContent = lazy(() =>
  import('./ScratchPadContent').then((m) => ({ default: m.ScratchPadContent })),
);

export function ScratchPadPage() {
  useDocumentTitle(pageTitle('My Scratch'));
  // Published outside the suspense boundary so the tab strip keeps a label
  // while the chunk loads.
  useAppHeader({ title: 'My Scratch' });
  return (
    <div
      className="my-scratch-page flex h-full min-h-0 flex-col bg-studio"
      data-testid="my-scratch-page"
    >
      <LearnClusterBar cluster="practice" activeTab="scratch" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Suspense
          fallback={
            <div className="scratch-page__loading" data-testid="scratch-chunk-loading">
              <RouteFallback variant="page" label="Opening My Scratch" />
            </div>
          }
        >
          <ScratchPadContent />
        </Suspense>
      </div>
    </div>
  );
}
