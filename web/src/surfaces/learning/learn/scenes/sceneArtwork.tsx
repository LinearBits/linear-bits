import { memo, type CSSProperties } from 'react';
import { LockIcon } from 'lucide-react';
import { sameOriginCatalogUrl } from '@linearbits/shared/assets/catalog-url';
import { SCENE_BOOK_THUMBNAILS } from '@/content/_generated/sceneBookThumbnails';
import { ContentMark } from '@/components/shared/ContentMark';
import { SceneArt } from './sceneArt';
import { isTwoSumFamilySceneId, TwoSumFamilySceneArt } from './twoSumFamilySceneArt';
import type { SceneSample } from './sceneBookTypes';
import { sceneLocked } from './sceneLock';
import { PhotoSceneOverlay } from '@/components/shared/PhotoSceneOverlay';

// Memoized because `sample` is an element of the cached volume array, so its
// identity holds while the book re-renders around it (a notes roll inside the
// view-transition flushSync, or a pick on the other leaf).
export const SceneArtwork = memo(function SceneArtwork({
  sample,
  className = '',
}: {
  sample: SceneSample;
  className?: string;
}) {
  /**
   * A withheld plate carries a placeholder art spec, which would otherwise
   * paint an empty rail and read as broken artwork rather than as a lock.
   * Handling it here — not at each of the four call sites — is what guarantees
   * no surface can accidentally present a redaction as a scene.
   */
  if (sceneLocked(sample)) {
    return (
      <span
        className={`scene-book__art scene-book__art--locked ${className}`.trim()}
        data-scene-art-locked=""
        role="img"
        aria-label={`${sample.title} (locked)`}
      >
        <LockIcon aria-hidden="true" />
      </span>
    );
  }

  if (sample.art.kind === 'drawn') {
    return (
      <span
        className={`scene-book__art scene-book__art--drawn${isTwoSumFamilySceneId(sample.id) ? ' scene-book__art--family' : ''} ${className}`.trim()}
        aria-hidden="true"
      >
        {isTwoSumFamilySceneId(sample.id) ? (
          <TwoSumFamilySceneArt id={sample.id} />
        ) : (
          <SceneArt spec={sample.art.spec} title={sample.title} />
        )}
      </span>
    );
  }

  const thumb = className.split(/\s+/).includes('scene-book__art--thumb');
  const imagePath = sameOriginCatalogUrl(sample.art.src);
  const imageSrc = thumb ? (SCENE_BOOK_THUMBNAILS[imagePath] ?? imagePath) : imagePath;
  return (
    <span
      className={`scene-book__art${sample.art.overlay ? ' scene-book__art--photo-story' : ''} ${className}`.trim()}
      aria-hidden="true"
      style={
        {
          '--scene-image': `url(${imageSrc})`,
        } as CSSProperties
      }
    >
      {sample.art.overlay ? <PhotoSceneOverlay {...sample.art.overlay} /> : null}
      {thumb ? null : <ContentMark />}
    </span>
  );
});
