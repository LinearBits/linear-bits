import { useEffect, useRef } from 'react';
import { makeStars, pointerPull, starPoint, type Star } from './ideaBoardSky';

/** Night sky (dark theme) and dawn sky (light theme): background stops and star tints. */
const SKIES = {
  night: {
    top: '#04050b',
    bottom: '#07060f',
    nebulae: [
      { x: 0.18, y: 0.28, r: 0.55, color: 'rgba(48, 82, 190, 0.13)' },
      { x: 0.82, y: 0.74, r: 0.5, color: 'rgba(126, 64, 170, 0.1)' },
    ],
    tints: ['255, 255, 255', '255, 186, 132', '164, 204, 255', '255, 228, 160'],
    light: 'rgba(130, 170, 255, 0.07)',
    starAlpha: 1,
    starScale: 1,
    starStride: 1,
  },
  dawn: {
    top: '#f8f9fc',
    bottom: '#fdfaf7',
    nebulae: [
      { x: 0.04, y: 0.25, r: 0.48, color: 'rgba(120, 145, 225, 0.07)' },
      { x: 0.96, y: 0.8, r: 0.46, color: 'rgba(255, 175, 125, 0.07)' },
    ],
    tints: ['118, 126, 148', '88, 92, 156', '117, 151, 190', '189, 145, 118'],
    light: 'rgba(115, 145, 220, 0.07)',
    starAlpha: 0.55,
    starScale: 0.76,
    starStride: 4,
  },
} as const;

type Sky = (typeof SKIES)[keyof typeof SKIES];

const isNight = () =>
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

/** A soft white dot, drawn once and stamped under bright stars as their halo. */
function haloSprite(): HTMLCanvasElement | null {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 32;
  const ctx = sprite.getContext('2d');
  if (!ctx) return null;
  const glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  glow.addColorStop(0.25, 'rgba(255, 255, 255, 0.35)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 32);
  return sprite;
}

/** Room around the painted backdrop for its slight lean. */
const BACKDROP_MARGIN = 24;
/** A resting sky twinkles this long after the last pan, pointer move or return, then holds. */
const TWINKLE_MS = 10_000;

/** The sky's gradient and nebulae, once per size or theme (the frame only stamps stars on it). */
function paintBackdrop(
  backdrop: HTMLCanvasElement,
  sky: Sky,
  width: number,
  height: number,
  dpr: number,
): void {
  const w = width + BACKDROP_MARGIN * 2;
  const h = height + BACKDROP_MARGIN * 2;
  backdrop.width = Math.round(w * dpr);
  backdrop.height = Math.round(h * dpr);
  const ctx = backdrop.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, sky.top);
  base.addColorStop(1, sky.bottom);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (const nebula of sky.nebulae) {
    const radius = Math.max(width, height) * nebula.r;
    const cx = BACKDROP_MARGIN + nebula.x * width;
    const cy = BACKDROP_MARGIN + nebula.y * height;
    const cloud = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    cloud.addColorStop(0, nebula.color);
    cloud.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cloud;
    ctx.fillRect(0, 0, w, h);
  }
}

/**
 * The "Space" background. One canvas under the board: stars drift with the
 * camera by depth, lean away from the pointer and light up around it. It
 * animates only while the tab is visible and the board is on screen (`active`),
 * slows to a twinkle when nothing moves and stops a while later, and holds a
 * still sky under reduced motion. The backdrop is painted once per size or theme; a frame stamps stars.
 */
export function IdeaBoardStarfield({
  camX,
  camY,
  active = true,
}: {
  camX: number;
  camY: number;
  /** The board is on screen (not behind the Tools view): off, nothing draws. */
  active?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camera = useRef({ x: camX, y: camY });
  camera.current = { x: camX, y: camY };
  const activeRef = useRef(active);
  activeRef.current = active;
  /** Repaint now (and, unless still, keep animating a moment): the camera moved or the board came back. */
  const kickRef = useRef<(cameraMoved: boolean) => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !host || !ctx) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const halo = haloSprite();
    let sky: Sky = isNight() ? SKIES.night : SKIES.dawn;
    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    // The gradient and nebulae, painted once per size or theme with a margin to lean in.
    const backdrop = document.createElement('canvas');
    let fills: string[] = [];
    let rect = host.getBoundingClientRect();
    let cameraAt = 0;
    const pointer = { x: 0, y: 0, inside: false, movedAt: 0 };
    const eased = { x: 0, y: 0, leanX: 0, leanY: 0, pull: 0 };
    let frame = 0;
    let lastDraw = 0;
    let wokeAt = 0;

    const paint = (time: number) => {
      const seconds = time / 1000;
      // Ease toward the pointer: the lean, the glow's centre and its strength.
      const leaning = pointer.inside && !still;
      const targetLeanX = leaning ? -((pointer.x - width / 2) / width) * 48 : 0;
      const targetLeanY = leaning ? -((pointer.y - height / 2) / height) * 48 : 0;
      const k = still ? 1 : 0.08;
      eased.leanX += (targetLeanX - eased.leanX) * k;
      eased.leanY += (targetLeanY - eased.leanY) * k;
      eased.x += (pointer.x - eased.x) * (still ? 1 : 0.18);
      eased.y += (pointer.y - eased.y) * (still ? 1 : 0.18);
      eased.pull += ((pointer.inside && !still ? 1 : 0) - eased.pull) * 0.1;

      ctx.globalAlpha = 1;
      ctx.drawImage(
        backdrop,
        -BACKDROP_MARGIN + eased.leanX * 0.2,
        -BACKDROP_MARGIN + eased.leanY * 0.2,
        width + BACKDROP_MARGIN * 2,
        height + BACKDROP_MARGIN * 2,
      );
      if (eased.pull > 0.01) {
        const light = ctx.createRadialGradient(eased.x, eased.y, 0, eased.x, eased.y, 220);
        light.addColorStop(0, sky.light);
        light.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = eased.pull;
        ctx.fillStyle = light;
        ctx.fillRect(eased.x - 220, eased.y - 220, 440, 440);
      }

      const { x: camX, y: camY } = camera.current;
      // Stars come sorted by tint: the fill changes a handful of times a frame.
      let fill = '';
      for (const star of stars) {
        const spot = starPoint(star, width, height, camX, camY, eased.leanX, eased.leanY);
        let { x, y } = spot;
        const dx = x - eased.x;
        const dy = y - eased.y;
        const pull = eased.pull > 0.01 ? pointerPull(dx, dy) * eased.pull : 0;
        if (pull > 0) {
          // Near the pointer a star steps aside (near layers more) and brightens.
          const distance = Math.hypot(dx, dy) || 1;
          const push = pull * 18 * (0.4 + star.depth);
          x += (dx / distance) * push;
          y += (dy / distance) * push;
        }
        const twinkle = still ? 1 : 0.72 + 0.28 * Math.sin(seconds * star.speed + star.phase);
        // Keep the light sky's smaller specks subtle until the pointer passes them.
        const alpha = Math.min(1, star.alpha * twinkle * sky.starAlpha + pull * 0.6);
        const radius = star.radius * sky.starScale * (1 + pull * 0.8);
        if (star.glow && halo && sky === SKIES.night) {
          const size = radius * 11;
          ctx.globalAlpha = alpha * 0.7;
          ctx.drawImage(halo, x - size / 2, y - size / 2, size, size);
        }
        ctx.globalAlpha = alpha;
        const next = fills[star.tint] ?? fills[0]!;
        if (next !== fill) {
          fill = next;
          ctx.fillStyle = fill;
        }
        if (radius < 1.1) {
          ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        } else {
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    // A pan (wheel, keys, trackpad) moves the stars at full rate for a moment.
    const settled = () =>
      performance.now() - cameraAt > 300 &&
      (Math.abs(eased.leanX) + Math.abs(eased.leanY) < 0.5 ||
        performance.now() - pointer.movedAt > 1500);
    const tick = (time: number) => {
      frame = 0;
      if (document.visibilityState !== 'visible' || !activeRef.current) return;
      // A resting sky only twinkles: ~20 fps is plenty for that.
      if (!settled() || time - lastDraw >= 48) {
        lastDraw = time;
        paint(time);
      }
      // Idle: the last frame holds until the next kick.
      if (settled() && performance.now() - wokeAt > TWINKLE_MS) return;
      frame = window.requestAnimationFrame(tick);
    };
    const start = () => {
      if (!activeRef.current) return;
      wokeAt = performance.now();
      if (still) paint(performance.now());
      else if (!frame) frame = window.requestAnimationFrame(tick);
    };
    kickRef.current = (cameraMoved) => {
      if (cameraMoved) cameraAt = performance.now();
      start();
    };

    const resize = () => {
      rect = host.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = makeStars(width, height)
        .filter((_, index) => index % sky.starStride === 0)
        .sort((a, b) => a.tint - b.tint);
      fills = sky.tints.map((tint) => `rgb(${tint})`);
      paintBackdrop(backdrop, sky, width, height, dpr);
      paint(performance.now());
    };

    const onMove = (event: PointerEvent) => {
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.inside = true;
      pointer.movedAt = performance.now();
      start();
    };
    const onLeave = () => {
      pointer.inside = false;
      pointer.movedAt = performance.now();
      start();
    };
    const onEnter = () => {
      rect = host.getBoundingClientRect();
    };
    const onVisible = () => start();
    // The app's theme switch: dark gives night, light gives dawn.
    const themeWatch = new MutationObserver(() => {
      const next = isNight() ? SKIES.night : SKIES.dawn;
      if (next === sky) return;
      sky = next;
      resize();
    });
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const sizeWatch = new ResizeObserver(resize);
    sizeWatch.observe(host);
    // A still sky does not follow the pointer.
    if (!still) {
      host.addEventListener('pointermove', onMove, { passive: true });
      host.addEventListener('pointerleave', onLeave);
      host.addEventListener('pointerenter', onEnter);
    }
    document.addEventListener('visibilitychange', onVisible);
    resize();
    start();
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      themeWatch.disconnect();
      sizeWatch.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('pointerenter', onEnter);
      document.removeEventListener('visibilitychange', onVisible);
      kickRef.current = () => {};
    };
  }, []);

  useEffect(() => {
    kickRef.current(true);
  }, [camX, camY]);
  useEffect(() => {
    if (active) kickRef.current(false);
  }, [active]);

  return <canvas ref={canvasRef} className="idea-board__space" aria-hidden />;
}
