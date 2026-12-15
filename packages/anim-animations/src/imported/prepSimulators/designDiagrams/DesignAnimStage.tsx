import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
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

/**
 * Largest scale at which a step's art fits its stage. The art is scaled about
 * the stage's centre, so each side of the ink is checked against the room on
 * that side: the bare box horizontally, the caption's top edge below.
 */
function fitArtScale(ghost: HTMLElement, bare: DOMRect, zoom: number): number {
  const stage = ghost.querySelector<HTMLElement>('.danim__stage');
  const art = ghost.querySelector<HTMLElement>('.danim__art');
  const inkRoot = art ?? stage;
  if (!inkRoot || inkRoot.offsetWidth === 0) return AUTHORED_ART_SCALE;
  const box = inkRoot.getBoundingClientRect();
  // Rects carry the art scale in force now and any ancestor zoom (the studio
  // canvas); divide both out for the art's own size. Rooms and ink are both in
  // screen pixels, so their ratio needs only the art scale.
  const current = box.width / inkRoot.offsetWidth / zoom;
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
  const anchorY = b;
  let scale = Infinity;
  const limit = (room: number, ink: number) => {
    if (ink > 0.5) scale = Math.min(scale, (room * current) / ink);
  };
  const gap = ART_GAP * zoom;
  limit(cx - bare.left - gap, cx - l);
  limit(bare.right - gap - cx, r - cx);
  // Bottom-anchored scale (transform-origin: center bottom in the panel host).
  limit(anchorY - bare.top - gap, anchorY - t);
  limit(floor - anchorY, 0.75);
  if (!Number.isFinite(scale) || scale <= 0) return AUTHORED_ART_SCALE;
  return Math.min(ART_SCALE_CEILING, Math.max(0.5, scale));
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
  const [artScale, setArtScale] = useState(AUTHORED_ART_SCALE);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // One scale for the whole loop, from hidden copies of every step.
  useClientLayoutEffect(() => {
    const bare = bareRef.current;
    const ghosts = ghostsRef.current;
    if (!Anim || !bare || !ghosts) return;
    const fit = () => {
      const box = bare.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || bare.offsetWidth === 0) return;
      const zoom = box.width / bare.offsetWidth;
      let next = ART_SCALE_CEILING;
      for (const ghost of Array.from(ghosts.children) as HTMLElement[]) {
        next = Math.min(next, fitArtScale(ghost, box, zoom));
      }
      setArtScale(Math.max(0.5, Math.floor(next * 100) / 100));
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(bare);
    return () => ro.disconnect();
  }, [Anim, problemId]);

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
      Anim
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
    [Anim, problemId, title],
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
        <div ref={ghostsRef} className="design-anim-bare__ghosts" aria-hidden="true">
          {ghosts}
        </div>
      </div>
      <div className="design-anim-controls nodrag nopan">
        <div className="design-anim-controls__playback">
          <button
            type="button"
            className={cn(
              'design-anim-controls__btn',
              playing ? 'is-playing' : 'is-stopped',
            )}
            onClick={() => setPlaying((p) => !p)}
            title={playing ? 'Pause' : 'Play'}
            aria-label={playing ? 'Pause animation' : 'Play animation'}
            aria-pressed={playing}
          >
            {playing ? (
              <Pause className="design-anim-controls__icon" aria-hidden />
            ) : (
              <Play className="design-anim-controls__icon" aria-hidden />
            )}
          </button>

          <button
            type="button"
            className="design-anim-controls__btn"
            onClick={handlePrevStep}
            title="Previous step"
            aria-label="Previous step"
          >
            <ChevronLeft className="design-anim-controls__icon" aria-hidden />
          </button>

          <button
            type="button"
            className="design-anim-controls__btn"
            onClick={handleNextStep}
            title="Next step"
            aria-label="Next step"
          >
            <ChevronRight className="design-anim-controls__icon" aria-hidden />
          </button>

          <button
            type="button"
            className="design-anim-controls__btn"
            onClick={handleReplay}
            title="Restart animation"
            aria-label="Restart animation"
          >
            <RotateCcw className="design-anim-controls__icon" aria-hidden />
          </button>
        </div>

        {/* Stepper pips */}
        <div className="design-anim-controls__stepper" role="group" aria-label="Animation steps">
          {STEPS.map((s) => (
            <button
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
