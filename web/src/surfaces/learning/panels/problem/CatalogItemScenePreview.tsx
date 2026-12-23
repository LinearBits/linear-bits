import { Suspense, useMemo, useState, type ReactNode } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, ImagesIcon } from 'lucide-react';
import { problemContentIdForItem } from '@/content/catalog';
import type { Item } from '@/content/types';
import { PLUGIN_META_SUMMARY } from '@/core/pluginMetaSummary';
import { hasFrontIllustration } from '@/content/removedIllustrations';
import { ProblemIllustration } from '@/surfaces/learning/panels/problem/ProblemIllustration';
import { ProblemMemoryVisual } from '@/surfaces/learning/panels/problem/ProblemMemoryVisual';
import { buildProblemIllustration } from '@/surfaces/learning/panels/problem/problemIllustrationModel';
import { useProblemStudioMemory } from '@/surfaces/learning/panels/problem/problemStudioMemory';
import './catalog-item-scene-preview.css';

/**
 * What the locked problem actually looks like, shown on its own wall.
 *
 * The wall used to be a lock icon and a sentence, so the highest-intent moment
 * in the funnel described the problem by title alone. The studio's second
 * column carries a scene gallery for every problem; this renders one of those
 * scenes here, from the SAME renderers, so the pitch shows the thing instead of
 * naming it.
 *
 * Only public catalog material is used. Scene Book plates live behind their
 * own fetch, so a lock wall must not preview content it is refusing. What is
 * left is the memory scene and the data illustration, both drawn client-side
 * from public catalog metadata.
 */

type PlateKind = 'memory' | 'illustration';

interface ScenePlate {
  kind: PlateKind;
  eyebrow: string;
  title: string;
  art: ReactNode;
}

function MetaChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="cat-scene__meta-chip">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function CatalogItemScenePreview({ item }: { item: Item }) {
  const { memory, isCovered, isLoading: memoryLoading } = useProblemStudioMemory(item);
  const contentId = problemContentIdForItem(item).trim().toLowerCase();
  const showFront = hasFrontIllustration(contentId);
  // One draw per mount. Recomputing per render would reshuffle the plate on
  // every keystroke in the sign-in popover behind it.
  const [seed] = useState(() => Math.random());
  const [picked, setPicked] = useState<number | null>(null);

  // Inputs belong to the full problem brief and can include paid examples.
  // The locked wall stays on public catalog/plugin metadata and lets the
  // illustration model choose its own neutral sample.
  const input = undefined;
  const model = useMemo(
    () =>
      showFront
        ? buildProblemIllustration({
            id: problemContentIdForItem(item),
            title: item.title,
            tags: item.tags,
            input,
          })
        : null,
    [input, item, showFront],
  );

  const plates = useMemo<ScenePlate[]>(() => {
    const list: ScenePlate[] = [];
    if (memory && showFront) {
      list.push({
        kind: 'memory',
        eyebrow: 'Memory scene',
        title: memory.sceneTitle,
        art: (
          <Suspense fallback={<span className="cat-scene__art-loading" aria-hidden="true" />}>
            <ProblemMemoryVisual memory={memory} emphasis="story" />
          </Suspense>
        ),
      });
    }
    // The public-metadata illustration is useful when no authored memory scene
    // exists, but it is not a second preview of paid brief content.
    if (showFront && !memoryLoading && list.length === 0) {
      list.push({
        kind: 'illustration',
        eyebrow: 'Problem illustration',
        title: model?.label ?? item.title,
        art: <ProblemIllustration item={item} input={input} />,
      });
    }
    return list;
  }, [input, item, memory, memoryLoading, model, showFront]);

  const total = plates.length;
  const drawn = total > 0 ? Math.min(Math.floor(seed * total), total - 1) : 0;
  const index = Math.min(picked ?? drawn, Math.max(0, total - 1));
  const plate = plates[index];
  const settled = !(isCovered && memoryLoading);

  const pattern = PLUGIN_META_SUMMARY[contentId]?.p;
  const meta: { label: string; value: string }[] = [];
  if (item.difficulty) meta.push({ label: 'Difficulty', value: item.difficulty });
  if (pattern) meta.push({ label: 'Pattern', value: pattern });
  if (item.estimatedMinutes) {
    meta.push({ label: 'Typical time', value: `${item.estimatedMinutes} min` });
  }

  return (
    <div className="cat-scene" data-testid="catalog-item-scene-preview">
      <div className="cat-scene__top">
        <span className="cat-scene__kicker">
          <ImagesIcon aria-hidden="true" />
          Inside this problem
        </span>
        {total > 1 ? (
          <span className="cat-scene__count">
            {index + 1} / {total}
          </span>
        ) : null}
      </div>

      {showFront ? (
        <figure className="cat-scene__plate">
          <div className="cat-scene__stage">
            <div className="cat-scene__frame" data-plate={plate?.kind}>
              {plate ? plate.art : <span className="cat-scene__art-loading" aria-hidden="true" />}
            </div>
            {total > 1 ? (
              <>
                <button
                  tabIndex={0}
                  type="button"
                  className="cat-scene__nav cat-scene__nav--previous"
                  aria-label="Previous scene"
                  disabled={index === 0}
                  onClick={() => setPicked(Math.max(0, index - 1))}
                >
                  <ChevronLeftIcon aria-hidden="true" />
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="cat-scene__nav cat-scene__nav--next"
                  aria-label="Next scene"
                  disabled={index === total - 1}
                  onClick={() => setPicked(Math.min(total - 1, index + 1))}
                >
                  <ChevronRightIcon aria-hidden="true" />
                </button>
              </>
            ) : null}
          </div>
          <figcaption className="cat-scene__caption" aria-live="polite" aria-atomic="true">
            <span>{settled && plate ? plate.eyebrow : 'Scene'}</span>
            <strong>{plate?.title ?? item.title}</strong>
          </figcaption>
        </figure>
      ) : null}

      {item.summary ? <p className="cat-scene__ask">{item.summary}</p> : null}

      {meta.length > 0 ? (
        <div className="cat-scene__meta">
          {meta.map((entry) => (
            <MetaChip key={entry.label} label={entry.label} value={entry.value} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
