import { useCallback, useState } from 'react';
import { ArrowLeftIcon, ShapesIcon } from 'lucide-react';
import { pagePath, pathnameRest, pushAppUrl, replaceAppUrl } from '@/lib/navigation/appRoute';
import { useAppUrlSync } from '../useExperimentSubroute';
import {
  PATTERN_PREVIEW_CANVAS_IDS,
  PATTERN_PREVIEWS,
  getPatternPreview,
  isPatternPreviewCanvasId,
  type PatternPreviewCanvasId,
} from './patternPreviewData';
import { PatternPreviewScene } from './PatternPreviewScene';
import './PatternPreviewsPage.css';

type PatternPreviewsPageProps = {
  onBack: () => void;
};

type RouteState =
  { mode: 'hub' } | { mode: 'canvas'; canvas: PatternPreviewCanvasId; invalid: boolean };

function routeState(): RouteState | null {
  if (typeof location === 'undefined') return { mode: 'hub' };
  const parts = pathnameRest(location.pathname).split('/').filter(Boolean);
  // experiments / pattern-previews / [canvas?]. Another route's sub-path is not
  // an invalid canvas: the URL listeners fire before this page unmounts.
  if (parts[1] !== 'pattern-previews') return null;
  const candidate = parts[2];
  if (!candidate) return { mode: 'hub' };
  if (isPatternPreviewCanvasId(candidate)) {
    return { mode: 'canvas', canvas: candidate, invalid: parts.length > 3 };
  }
  return { mode: 'canvas', canvas: PATTERN_PREVIEW_CANVAS_IDS[0], invalid: true };
}

function hubPath(): string {
  return `${pagePath('experiments')}/pattern-previews`;
}

function canvasPath(canvas: PatternPreviewCanvasId): string {
  return `${hubPath()}/${canvas}`;
}

export function PatternPreviewsPage({ onBack }: PatternPreviewsPageProps) {
  const [route, setRoute] = useState<RouteState>(() => routeState() ?? { mode: 'hub' });

  useAppUrlSync(() => {
    const next = routeState();
    if (!next) return;
    setRoute(next);
    if (next.mode === 'canvas' && next.invalid) {
      replaceAppUrl(canvasPath(next.canvas));
    }
  });

  const openHub = useCallback(() => {
    pushAppUrl(hubPath());
    setRoute({ mode: 'hub' });
  }, []);

  const openCanvas = useCallback((canvas: PatternPreviewCanvasId) => {
    pushAppUrl(canvasPath(canvas));
    setRoute({ mode: 'canvas', canvas, invalid: false });
  }, []);

  const active = route.mode === 'canvas' ? getPatternPreview(route.canvas) : null;

  return (
    <div className="pattern-previews-page">
      <header className="pattern-previews-page__masthead">
        <button tabIndex={0} className="pattern-previews-page__back" type="button" onClick={onBack}>
          <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden />
          All experiments
        </button>
        <div className="pattern-previews-page__title-row">
          <p className="pattern-previews-page__eyebrow">Landing art study</p>
          <h1>
            <ShapesIcon
              className="mr-2 inline h-6 w-6 align-[-0.15em] text-[var(--accent)]"
              aria-hidden
            />
            Pattern Previews
          </h1>
          <p className="pattern-previews-page__lead">
            Ten simple SVG pattern studies for the landing “Learn the patterns” slot. Open a canvas,
            then tell the agent which id to ship.
          </p>
        </div>
        <nav className="pattern-previews-page__tabs" aria-label="Pattern preview canvases">
          <button
            tabIndex={0}
            type="button"
            className="pattern-previews-page__tab"
            aria-current={route.mode === 'hub' ? 'page' : undefined}
            onClick={openHub}
          >
            Hub
          </button>
          {PATTERN_PREVIEWS.map((preview) => (
            <button
              tabIndex={0}
              key={preview.id}
              type="button"
              className="pattern-previews-page__tab"
              aria-current={
                route.mode === 'canvas' && route.canvas === preview.id ? 'page' : undefined
              }
              onClick={() => openCanvas(preview.id)}
            >
              {preview.title}
            </button>
          ))}
        </nav>
      </header>

      {route.mode === 'hub' ? (
        <div className="pattern-previews-page__hub" data-testid="pattern-previews-hub">
          {PATTERN_PREVIEWS.map((preview) => (
            <button
              tabIndex={0}
              key={preview.id}
              type="button"
              className="pattern-previews-page__card"
              onClick={() => openCanvas(preview.id)}
            >
              <div className="pattern-previews-page__card-art">
                <PatternPreviewScene kind={preview.id} thumb />
              </div>
              <div>
                <p className="pattern-previews-page__id">{preview.id}</p>
                <h2>{preview.title}</h2>
                <p>{preview.blurb}</p>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <section
          className="pattern-previews-page__stage"
          data-testid="pattern-previews-stage"
          aria-labelledby="pattern-preview-stage-title"
        >
          <div className="pattern-previews-page__stage-head">
            <div>
              <p className="pattern-previews-page__id">{active!.id}</p>
              <h2 id="pattern-preview-stage-title">{active!.title}</h2>
              <p>{active!.blurb}</p>
            </div>
            <button
              tabIndex={0}
              type="button"
              className="pattern-previews-page__tab"
              onClick={openHub}
            >
              Back to hub
            </button>
          </div>
          <div className="pattern-previews-page__art">
            <PatternPreviewScene kind={route.canvas} />
          </div>
        </section>
      )}
    </div>
  );
}
