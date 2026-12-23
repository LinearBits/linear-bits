import { useEffect, useRef, useState } from 'react';
import type { PresentationSlide } from './ideaBoardPresentation';
import { IdeaBoardSlideThumb, type ThumbScene } from './IdeaBoardSlideThumb';

const IDLE_MS = 2600;
const LASER_TRAIL_MS = 380;

export function usePresenterIdle(pinned: boolean): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches)
      return;
    let timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    };
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);
  return idle && !pinned;
}

export function LaserLayer({ stageRef }: { stageRef: React.RefObject<HTMLDivElement | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const points: { x: number; y: number; t: number }[] = [];
    let frame = 0;
    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    const onMove = (event: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      points.push({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        t: performance.now(),
      });
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const draw = () => {
      frame = 0;
      const now = performance.now();
      while (points.length && now - points[0]!.t > LASER_TRAIL_MS) points.shift();
      const rect = stage.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      for (let i = 1; i < points.length; i += 1) {
        const a = points[i - 1]!;
        const b = points[i]!;
        const life = 1 - (now - b.t) / LASER_TRAIL_MS;
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 * life})`;
        ctx.lineWidth = 2 + 6 * life;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      const head = points[points.length - 1];
      if (head) {
        const glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 16);
        glow.addColorStop(0, 'rgba(255, 90, 90, 0.95)');
        glow.addColorStop(0.35, 'rgba(239, 68, 68, 0.55)');
        glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(head.x, head.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (points.length > 1) frame = requestAnimationFrame(draw);
    };
    stage.addEventListener('pointermove', onMove);
    return () => {
      stage.removeEventListener('pointermove', onMove);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [stageRef]);
  return <canvas ref={canvasRef} className="idea-present__laser" aria-hidden="true" />;
}

function gridColumns(count: number): number {
  return Math.max(2, Math.min(6, Math.ceil(Math.sqrt(count * 1.6))));
}

export function OverviewGrid({
  slides,
  index,
  scene,
  onPick,
}: {
  slides: readonly PresentationSlide[];
  index: number;
  scene: ThumbScene | undefined;
  onPick: (index: number) => void;
}) {
  const gridRef = useRef<HTMLOListElement>(null);
  const cols = gridColumns(slides.length);
  useEffect(() => {
    gridRef.current
      ?.querySelector<HTMLButtonElement>('[aria-current="step"]')
      ?.focus({ preventScroll: false });
  }, []);
  const onKeyDown = (event: React.KeyboardEvent<HTMLOListElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const items = [...(gridRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    items[Math.max(0, Math.min(items.length - 1, (at < 0 ? index : at) + step))]?.focus();
  };
  return (
    <div className="idea-present__grid nodrag" role="dialog" aria-label="All slides">
      <ol
        ref={gridRef}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        onKeyDown={onKeyDown}
      >
        {slides.map((entry, at) => (
          <li key={entry.id}>
            <button
              tabIndex={0}
              type="button"
              aria-current={at === index ? 'step' : undefined}
              aria-label={`Slide ${at + 1}: ${entry.title}`}
              onClick={() => onPick(at)}
            >
              <span className="idea-present__grid-thumb">
                {scene ? <IdeaBoardSlideThumb slide={entry} scene={scene} /> : null}
                <span className="idea-present__grid-num">{at + 1}</span>
              </span>
              <span className="idea-present__grid-title">{entry.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
