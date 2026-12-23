import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { cn } from '@linear-anim/runtime';
import { getDesignAnimation } from './animations/registry';
import './animations/design-anim-stage.css';

const BASE_MS = 1150;
const SPEED_MIN = 0.25;
const SPEED_MAX = 3;
const SPEED_STEP = 0.25;
/** Playback speed while the pointer rests on the art, so a learner can read a step. */
const HOVER_SPEED = 0.4;

function formatSpeed(speed: number): string {
  return `${Number(speed.toFixed(2))}×`;
}

/** Reference scale for compact atlas cards (~627 × 189px). */
const AUTHORED_ART_SCALE = 1.25;
/** Tall architecture / canvas panels may scale bespoke art beyond the atlas size. */
const ART_SCALE_CEILING = 4;
/** Measure before paint in the browser; a no-op (and no warning) when rendered on a server. */
const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const ART_GAP = 8;
const STEPS = [0, 1, 2, 3, 4, 5] as const;

interface GhostInkMetrics {
  halfSpanX: number;
  inkHeight: number;
  anchorBottomInset: number;
  floorGap: number;
}

/** Measure unscaled ink geometry for one step so hidden ghost clones can unmount right after mount. */
function measureGhostInk(ghost: HTMLElement, bare: DOMRect, zoom: number): GhostInkMetrics | null {
  const stage = ghost.querySelector<HTMLElement>('.danim__stage');
  const art = ghost.querySelector<HTMLElement>('.danim__art');
  const inkRoot = art ?? stage;
  if (!inkRoot || inkRoot.offsetWidth === 0) return null;
  const box = inkRoot.getBoundingClientRect();
  // Rects carry the art scale in force now and any ancestor zoom (the studio
  // canvas); divide both out for the art's own size. Rooms and ink are both in
  // screen pixels, so their ratio needs only the art scale.
  const current = box.width / inkRoot.offsetWidth / zoom;
  if (!Number.isFinite(current) || current <= 0) return null;
  const scaleFactor = zoom * current;
  const cx = box.left + box.width / 2;
  let l = cx;
  let r = cx;
  let t = box.bottom;
  let b = box.top;
  for (const el of inkRoot.getElementsByTagName('*')) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    l = Math.min(l, rect.left);
    r = Math.max(r, rect.right);
    t = Math.min(t, rect.top);
    b = Math.max(b, rect.bottom);
  }
  const cap = ghost.querySelector<HTMLElement>('.danim__cap')?.getBoundingClientRect();
  const floor = (cap ? cap.top : bare.bottom) - 4 * zoom;
  return {
    halfSpanX: Math.max(cx - l, r - cx) / scaleFactor,
    inkHeight: Math.max(0, b - t) / scaleFactor,
    anchorBottomInset: (bare.bottom - b) / zoom,
    floorGap: (floor - b) / zoom,
  };
}

function fitScaleFromMetrics(
  metrics: readonly GhostInkMetrics[],
  bareW: number,
  bareH: number,
): number {
  let next = ART_SCALE_CEILING;
  for (const m of metrics) {
    let scale = Infinity;
    if (m.halfSpanX > 0) {
      const availX = bareW / 2 - ART_GAP;
      if (availX > 0.5) scale = Math.min(scale, availX / m.halfSpanX);
    }
    if (m.inkHeight > 0) {
      const availTop = bareH - m.anchorBottomInset - ART_GAP;
      if (availTop > 0.5) scale = Math.min(scale, availTop / m.inkHeight);
    }
    if (m.floorGap > 0.5) {
      scale = Math.min(scale, m.floorGap / 0.75);
    }
    if (!Number.isFinite(scale) || scale <= 0) scale = AUTHORED_ART_SCALE;
    next = Math.min(next, Math.min(ART_SCALE_CEILING, Math.max(0.5, scale)));
  }
  return Math.max(0.5, Math.floor(next * 100) / 100);
}

/**
 * Interactive design animation stage for the Architecture / Trace board.
 * Fills panel height; transport features full play/pause, prev/next step buttons,
 * 6-step scrubber pips, replay, and speed controls.
 */
export function DesignAnimStage({
  problemId,
  title,
}: {
  problemId?: string | undefined;
  title?: string | undefined;
}) {
  const Anim = problemId ? getDesignAnimation(problemId) : undefined;
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(0.75);
  const [hovered, setHovered] = useState(false);
  const [pageVisible, setPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  );
  const effectiveSpeed = hovered ? Math.min(speed, HOVER_SPEED) : speed;
  const bareRef = useRef<HTMLDivElement>(null);
  const ghostsRef = useRef<HTMLDivElement>(null);
  const metricsRef = useRef<{ key: string; metrics: GhostInkMetrics[] } | null>(null);
  const [artScale, setArtScale] = useState(AUTHORED_ART_SCALE);
  const [measuredKey, setMeasuredKey] = useState<string | null>(null);
  const measureKey = `${problemId ?? ''}:${title ?? ''}`;
  const showGhosts = Boolean(Anim && measuredKey !== measureKey);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Measure hidden copies once per (Anim, problemId, title), cache numeric bounds, and unmount them.
  useClientLayoutEffect(() => {
    const bare = bareRef.current;
    if (!Anim || !bare) return;
    let rafId = 0;
    const fit = () => {
      const box = bare.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || bare.offsetWidth === 0) return;
      const zoom = box.width / bare.offsetWidth;
      if (!metricsRef.current || metricsRef.current.key !== measureKey) {
        const ghosts = ghostsRef.current;
        if (!ghosts) return;
        const measured: GhostInkMetrics[] = [];
        for (const ghost of Array.from(ghosts.children) as HTMLElement[]) {
          const m = measureGhostInk(ghost, box, zoom);
          if (m) measured.push(m);
        }
        if (measured.length === 0) return;
        metricsRef.current = { key: measureKey, metrics: measured };
        setMeasuredKey(measureKey);
      }
      const next = fitScaleFromMetrics(
        metricsRef.current.metrics,
        bare.offsetWidth,
        bare.offsetHeight,
      );
      setArtScale((prev) => (prev === next ? prev : next));
    };
    const scheduleFit = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        fit();
      });
    };
    fit();
    if (typeof ResizeObserver === 'undefined') {
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
      };
    }
    const ro = new ResizeObserver(scheduleFit);
    ro.observe(bare);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [Anim, measureKey]);

  useEffect(() => {
    if (!Anim) return;
    const reduce =
      typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setStep(5);
      setPlaying(false);
      return;
    }
    setStep(0);
    setPlaying(true);
  }, [Anim, problemId]);

  useEffect(() => {
    if (!Anim || !playing || !pageVisible) return;
    const reduce =
      typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;

    const ms = Math.max(120, BASE_MS / effectiveSpeed);
    const id = setInterval(() => {
      setStep((s) => (s >= 5 ? 0 : s + 1));
    }, ms);
    return () => clearInterval(id);
  }, [Anim, playing, pageVisible, effectiveSpeed]);

  const handleStepJump = (targetStep: number) => {
    setStep(targetStep);
  };

  const handlePrevStep = () => {
    setStep((s) => (s <= 0 ? 5 : s - 1));
  };

  const handleNextStep = () => {
    setStep((s) => (s >= 5 ? 0 : s + 1));
  };

  const handleReplay = () => {
    setStep(0);
    setPlaying(true);
  };

  const ghosts = useMemo(
    () =>
      Anim && showGhosts
        ? STEPS.map((ghostStep) => (
            <div key={ghostStep} className="design-anim-bare__ghost">
              <Anim
                step={ghostStep}
                running={ghostStep > 0}
                {...(problemId ? { problem: { id: problemId, title: title ?? '' } } : {})}
              />
            </div>
          ))
        : null,
    [Anim, showGhosts, problemId, title],
  );

  if (!Anim) return null;
  return (
    <div className="design-anim-stage" data-testid="design-anim-stage">
      <div
        ref={bareRef}
        className="design-anim-bare"
        style={{ '--danim-scale': artScale } as CSSProperties}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <Anim
          step={step}
          running={step > 0}
          {...(problemId ? { problem: { id: problemId, title: title ?? '' } } : {})}
        />
        {showGhosts ? (
          <div ref={ghostsRef} className="design-anim-bare__ghosts" aria-hidden="true">
            {ghosts}
          </div>
        ) : null}
      </div>
      <div className="design-anim-controls nodrag nopan">
        <div className="design-anim-controls__playback">
          <button
            tabIndex={0}
            type="button"
            className={cn('design-anim-controls__btn', playing ? 'is-playing' : 'is-stopped')}
            onClick={() => setPlaying((p) => !p)}
            title={playing ? 'Pause' : 'Play'}
            aria-label={playing ? 'Pause animation' : 'Play animation'}
            aria-pressed={playing}
          >
            {playing ? (
              <PauseIcon className="design-anim-controls__icon" aria-hidden />
            ) : (
              <PlayIcon className="design-anim-controls__icon" aria-hidden />
            )}
          </button>

          <button
            tabIndex={0}
            type="button"
            className="design-anim-controls__btn"
            onClick={handlePrevStep}
            title="Previous step"
            aria-label="Previous step"
          >
            <ChevronLeftIcon className="design-anim-controls__icon" aria-hidden />
          </button>

          <button
            tabIndex={0}
            type="button"
            className="design-anim-controls__btn"
            onClick={handleNextStep}
            title="Next step"
            aria-label="Next step"
          >
            <ChevronRightIcon className="design-anim-controls__icon" aria-hidden />
          </button>

          <button
            tabIndex={0}
            type="button"
            className="design-anim-controls__btn"
            onClick={handleReplay}
            title="Restart animation"
            aria-label="Restart animation"
          >
            <RotateCcwIcon className="design-anim-controls__icon" aria-hidden />
          </button>
        </div>

        {/* Stepper pips */}
        <div className="design-anim-controls__stepper" role="group" aria-label="Animation steps">
          {STEPS.map((s) => (
            <button
              tabIndex={0}
              key={s}
              type="button"
              className={cn(
                'design-anim-controls__pip',
                s === step && 'is-active',
                s < step && 'is-visited',
              )}
              onClick={() => handleStepJump(s)}
              title={`Step ${s + 1} of 6`}
              aria-label={`Jump to step ${s + 1}`}
              aria-current={s === step ? 'step' : undefined}
            >
              <span className="design-anim-controls__pip-dot" />
            </button>
          ))}
          <span className="design-anim-controls__step-badge" aria-hidden="true">
            {step + 1}/6
          </span>
        </div>

        <label className="design-anim-controls__speed">
          <span className="design-anim-controls__speed-meta" aria-hidden="true">
            {formatSpeed(effectiveSpeed)}
          </span>
          <input
            type="range"
            className="design-anim-controls__range"
            min={SPEED_MIN}
            max={SPEED_MAX}
            step={SPEED_STEP}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            aria-label="Animation speed"
            aria-valuemin={SPEED_MIN}
            aria-valuemax={SPEED_MAX}
            aria-valuenow={speed}
            aria-valuetext={`${speed} times speed`}
          />
        </label>
      </div>
    </div>
  );
}

/** True when a bespoke animation exists for this problem id. */
export function hasDesignAnimation(problemId?: string): boolean {
  return !!(problemId && getDesignAnimation(problemId));
}
