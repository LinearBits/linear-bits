import { lazy, Suspense, useState } from 'react';
import './roomsStudio.css';
import { readStudioView } from './studioView';

const RoomsStudioContent = lazy(() =>
  import('./RoomsStudioContent').then((module) => ({ default: module.RoomsStudioContent })),
);

/** The studio's outline while its code arrives, so the page does not jump when it opens. */
function StudioSkeleton() {
  const [density] = useState(() => readStudioView().density);
  return (
    <div className="rooms-studio" data-density={density} role="status">
      <span className="rooms-studio__skeleton rooms-studio__skeleton--bar" aria-hidden="true" />
      <span className="rooms-studio__skeleton rooms-studio__skeleton--stage">
        <span>Opening the rooms…</span>
      </span>
      <span className="rooms-studio__skeleton-row" aria-hidden="true">
        <span className="rooms-studio__skeleton" />
        <span className="rooms-studio__skeleton" />
      </span>
    </div>
  );
}

export function RoomsStudio() {
  return (
    <Suspense fallback={<StudioSkeleton />}>
      <RoomsStudioContent />
    </Suspense>
  );
}
