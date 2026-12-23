import { lazy, Suspense, type CSSProperties } from 'react';
import { MousePointerClickIcon } from 'lucide-react';
import { ContentMark } from '@/components/shared/ContentMark';
import { cn } from '@/lib/utils/cn';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { readSceneChoice } from '@/store/user-prefs/sceneChoicePrefs';
import { openingScene, sceneLocked } from './sceneLock';
import type { SceneBookEntry, SceneSample } from './sceneBookTypes';

/** Archetype renderer stays out of every host chunk until a scene is shown. */
const LazySceneArt = lazy(() =>
  import('./sceneArt').then((module) => ({ default: module.SceneArt })),
);

/** Shared Scene Book plate renderer — same classes/tokens, still code-split. */
export const LazySceneArtwork = lazy(() =>
  import('./sceneArtwork').then((module) => ({ default: module.SceneArtwork })),
);

/** The learner's chosen sample, falling back to their first readable scene. */
export function selectedSample(
  entry: SceneBookEntry,
  saveDefault: boolean,
): SceneSample | undefined {
  return openingScene(entry, readSceneChoice(entry.problem.id, saveDefault));
}

function RecallArtwork({ sample, className }: { sample: SceneSample; className?: string }) {
  if (sample.art.kind === 'drawn') {
    return (
      <span className={cn('msr-art msr-art--drawn', className)} aria-hidden="true">
        <Suspense fallback={null}>
          <LazySceneArt spec={sample.art.spec} title={sample.title} />
        </Suspense>
      </span>
    );
  }
  return (
    <span
      className={cn('msr-art', className)}
      aria-hidden="true"
      style={{ '--msr-image': `url(${sample.art.src})` } as CSSProperties}
    >
      <ContentMark />
    </span>
  );
}

export type PeekTimers = { open?: number | undefined; close?: number | undefined };

export function clearPeekTimers(timers: PeekTimers): void {
  if (timers.open) window.clearTimeout(timers.open);
  if (timers.close) window.clearTimeout(timers.close);
  timers.open = undefined;
  timers.close = undefined;
}

export const PEEK_WIDTH = 272;
const PEEK_MARGIN = 8;
const PEEK_GAP = 10;

export type PeekLayout = {
  left: number;
  top: number;
  placement: 'above' | 'below';
  arrowX: number;
};

export function layoutPeek(anchor: DOMRect, height: number): PeekLayout {
  const left = Math.max(
    PEEK_MARGIN,
    Math.min(
      anchor.left + anchor.width / 2 - PEEK_WIDTH / 2,
      window.innerWidth - PEEK_WIDTH - PEEK_MARGIN,
    ),
  );
  const arrowX = Math.max(18, Math.min(anchor.left + anchor.width / 2 - left, PEEK_WIDTH - 18));
  const above = anchor.top - PEEK_GAP - height;
  if (above >= PEEK_MARGIN) return { left, top: above, placement: 'above', arrowX };
  return {
    left,
    top: Math.min(anchor.bottom + PEEK_GAP, window.innerHeight - height - PEEK_MARGIN),
    placement: 'below',
    arrowX,
  };
}

export function PeekBody({
  entry,
  allowed,
}: {
  entry: SceneBookEntry | null | undefined;
  allowed: boolean;
}) {
  const { canSave } = usePersonalizationAccess();
  if (allowed && entry === undefined) return <div className="msr-peek__loading" />;
  if (!allowed || !entry) {
    return (
      <div className="msr-peek__locked">
        <span>This scene could not be loaded.</span>
      </div>
    );
  }
  const sample = selectedSample(entry, canSave);
  if (!sample) {
    return (
      <>
        <span className="msr-peek__copy">
          <span className="msr-peek__eyebrow">{entry.eyebrow}</span>
          <strong>{entry.problem.title}</strong>
          <em>{entry.problem.mnemonic}</em>
        </span>
        <span className="msr-peek__hint">
          <MousePointerClickIcon aria-hidden="true" />
          <span className="sr-only">Click the brain for problem notes</span>
        </span>
      </>
    );
  }
  // Painted plates peek through the generated thumbnail, not the full plate.
  const thumbArt = sample.art.kind !== 'drawn' && !sceneLocked(sample);
  return (
    <>
      <span className="msr-peek__plate">
        {thumbArt ? (
          <>
            <Suspense fallback={null}>
              <LazySceneArtwork
                sample={sample}
                className="scene-book__art--thumb msr-peek__thumb"
              />
            </Suspense>
            <ContentMark />
          </>
        ) : (
          <RecallArtwork sample={sample} />
        )}
      </span>
      <span className="msr-peek__copy">
        <span className="msr-peek__eyebrow">{entry.eyebrow}</span>
        <strong>{sample.title}</strong>
        <small>{sample.trigger}</small>
        <em>{entry.problem.mnemonic}</em>
      </span>
      <span className="msr-peek__hint">
        <MousePointerClickIcon aria-hidden="true" />
        <span className="sr-only">Click the brain for the full scene</span>
      </span>
    </>
  );
}
