import { lazy, Suspense, useEffect, useState } from 'react';
import { ContentMark } from '@/components/shared/ContentMark';
import { ArrowRightIcon, BrainIcon, TriangleAlertIcon } from 'lucide-react';
import { loadSceneBookEntry } from '@/surfaces/learning/learn/scenes/sceneRecallLoader';
import { openingScene, readableScenes } from '@/surfaces/learning/learn/scenes/sceneLock';
import type { SceneBookEntry, SceneSample } from '@/surfaces/learning/learn/scenes/sceneBookTypes';
import { useSceneChoice } from '@/store/user-prefs/sceneChoicePrefs';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { ProblemGlyph } from '@/surfaces/learning/learn/marks/ProblemGlyph';
import { DeckCardHeader, DeckCta, OpenStudioLink } from './deckCardChrome';
import type { MemorizeCard as MemorizeCardData, ProblemBlock } from './deckModel';
import { tintFor } from './mobileCardTints';

/** Archetype renderer stays out of the deck chunk until a drawn scene shows. */
const LazySceneArt = lazy(() =>
  import('@/surfaces/learning/learn/scenes/sceneArt').then((module) => ({
    default: module.SceneArt,
  })),
);

/** Deck-local scene plate: blurred cover backdrop + contained artwork. */
function MemorizeArt({ sample }: { sample: SceneSample }) {
  if (sample.art.kind === 'drawn') {
    return (
      <div className="mobile-memorize-art mobile-memorize-art--drawn" aria-hidden="true">
        <Suspense fallback={null}>
          <LazySceneArt spec={sample.art.spec} title={sample.title} />
        </Suspense>
      </div>
    );
  }
  return (
    <div
      className="mobile-memorize-art"
      aria-hidden="true"
      style={{ '--mobile-scene-image': `url(${sample.art.src})` } as React.CSSProperties}
    >
      <ContentMark />
    </div>
  );
}

/**
 * Memory-scene opener — replaces the old animation card. The problem leads
 * with its Scene Book still (picture, trigger, mnemonic, steps, trap) so the
 * learner anchors the technique as an image before the rebuild. A token opens
 * the problem and its Scene Book; Pro uses no tokens. When no readable plate is
 * in hand the card falls back to the glyph and a recall prompt — not a Pro door.
 */
export function MemorizeCardView({
  card,
  block,
  problemIndex,
  problemCount,
  onContinue,
  onOpenStudio,
}: {
  card: MemorizeCardData;
  block: ProblemBlock;
  problemIndex: number;
  problemCount: number;
  onContinue: () => void;
  onOpenStudio?: () => void;
}) {
  const { item } = block;
  const tint = tintFor(item);
  const sceneEntryId = card.sceneEntryId;
  // Tagged with the id it was loaded for: the card is not remounted between
  // problems, so a bare entry kept showing the previous problem's scene (and
  // skipped the loading state) until the next one resolved.
  const [loaded, setLoaded] = useState<{ id: string; entry: SceneBookEntry | null }>();
  const entry = sceneEntryId && loaded?.id === sceneEntryId ? loaded.entry : undefined;
  const { canSave } = usePersonalizationAccess();
  const selectedSceneId = useSceneChoice(entry?.problem.id ?? item.id, canSave);

  useEffect(() => {
    if (!sceneEntryId) return;
    let live = true;
    void loadSceneBookEntry(sceneEntryId).then(
      (result) => {
        if (live) setLoaded({ id: sceneEntryId, entry: result });
      },
      () => {
        if (live) setLoaded({ id: sceneEntryId, entry: null });
      },
    );
    return () => {
      live = false;
    };
  }, [sceneEntryId]);

  const sample = entry ? openingScene(entry, selectedSceneId) : undefined;
  const allowed = entry ? readableScenes(entry).length > 0 : true;
  const hasScene = Boolean(sceneEntryId) && allowed;

  return (
    <div className="mobile-card-shell mobile-memorize-card ws-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-3">
      <DeckCardHeader
        block={block}
        problemIndex={problemIndex}
        problemCount={problemCount}
        pattern={block.pattern}
      />

      {hasScene && entry && sample ? (
        <>
          {/* No data-noswipe: the still is inert, so swiping across it must
              keep paging the deck — unlike the old interactive viz board. */}
          <div className="mobile-memorize-plate mt-2">
            <MemorizeArt sample={sample} />
            <div className="mobile-memorize-caption">
              <strong>{sample.title}</strong>
              <small>{sample.trigger}</small>
            </div>
          </div>
          <div className="mobile-memorize-copy mt-2.5">
            <p className="mobile-memorize-mnemonic">
              <BrainIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>{entry.problem.mnemonic}</strong>
                <span className="mobile-memorize-complexity">
                  {entry.problem.timeComplexity} time · {entry.problem.spaceComplexity} space
                </span>
              </span>
            </p>
            <ol className="mobile-memorize-steps">
              {entry.problem.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="mobile-memorize-trap">
              <TriangleAlertIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {entry.problem.pitfall}
            </p>
          </div>
        </>
      ) : hasScene && entry === undefined ? (
        <div
          className="mobile-memorize-plate mobile-memorize-plate--loading mt-2"
          role="status"
          aria-label="Loading memory scene"
        />
      ) : (
        <div className="mobile-memorize-fallback mt-2">
          <ProblemGlyph item={item} className="h-20 w-20 text-ink2" strokeWidth={1.4} />
          <p className="mobile-memorize-upsell">Picture the approach, then prove it below.</p>
        </div>
      )}

      <div className="mt-auto flex shrink-0 flex-col gap-2 pb-1 pt-3" data-noswipe>
        <DeckCta onClick={onContinue} background={tint} className="shrink-0">
          Continue
          <ArrowRightIcon className="h-4 w-4" />
        </DeckCta>
        {onOpenStudio && <OpenStudioLink onClick={onOpenStudio} className="mb-1" />}
      </div>
    </div>
  );
}
