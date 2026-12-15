import { describe, expect, it } from 'vitest';
import {
  CameraHistory,
  NO_INSETS,
  PRESENT_INSETS,
  animateViewport,
  autoPad,
  fitRect,
  flyPath,
  interpolateViewport,
  safeArea,
  screenRect,
  stepZoom,
  stickyZoom,
  visibleRect,
  wheelIntent,
  zoomAround,
  type Viewport,
} from './ideaBoardCamera';

const stage = { width: 1000, height: 600 };
/** The presenting tests' stage. */
const wide = { width: 1200, height: 800 };
const wheel = (patch: Partial<Parameters<typeof wheelIntent>[0]>) =>
  wheelIntent({
    deltaX: 0,
    deltaY: 0,
    deltaMode: 0,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...patch,
  });

describe('zoomAround', () => {
  it('keeps the world point under the anchor fixed', () => {
    const view = { x: 40, y: -20, zoom: 0.8 };
    const at = { x: 300, y: 200 };
    const worldBefore = { x: (at.x - view.x) / view.zoom, y: (at.y - view.y) / view.zoom };
    const next = zoomAround(view, 1.6, at);
    expect(next.zoom).toBe(1.6);
    expect((at.x - next.x) / next.zoom).toBeCloseTo(worldBefore.x);
    expect((at.y - next.y) / next.zoom).toBeCloseTo(worldBefore.y);
  });
});

describe('stepZoom', () => {
  it('lands on the next stop either way, within range', () => {
    expect(stepZoom(1, 1, 0.2, 1.8)).toBe(1.25);
    expect(stepZoom(1, -1, 0.2, 1.8)).toBe(0.75);
    expect(stepZoom(0.62, 1, 0.2, 1.8)).toBe(0.67);
    expect(stepZoom(0.62, -1, 0.2, 1.8)).toBe(0.5);
    expect(stepZoom(1.8, 1, 0.2, 1.8)).toBe(1.8);
    expect(stepZoom(0.2, -1, 0.2, 1.8)).toBe(0.2);
    // Almost on a stop counts as on it.
    expect(stepZoom(0.999, 1, 0.2, 1.8)).toBe(1.25);
  });
});

describe('stickyZoom', () => {
  it('lands on 100% when a pinch crosses it', () => {
    expect(stickyZoom({ zoom: 0.97, held: 0 }, 1.06, 0.2, 1.8)).toEqual({ zoom: 1, held: 0 });
    expect(stickyZoom({ zoom: 1.05, held: 0 }, 0.9, 0.2, 1.8)).toEqual({ zoom: 1, held: 0 });
  });

  it('holds at 100% until the pinch pulls past the detent', () => {
    let state = { zoom: 1, held: 0 };
    state = stickyZoom(state, 1.01, 0.2, 1.8);
    state = stickyZoom(state, 1.01, 0.2, 1.8);
    expect(state.zoom).toBe(1);
    state = stickyZoom(state, 1.03, 0.2, 1.8);
    expect(state.zoom).toBeGreaterThan(1.04);
    expect(state.held).toBe(0);
  });

  it('moves freely away from 100% and respects the range', () => {
    expect(stickyZoom({ zoom: 0.5, held: 0 }, 1.1, 0.2, 1.8).zoom).toBeCloseTo(0.55);
    expect(stickyZoom({ zoom: 1.7, held: 0 }, 1.5, 0.2, 1.8).zoom).toBe(1.8);
  });
});

describe('wheelIntent', () => {
  it('pans on two-finger trackpad scroll', () => {
    expect(wheel({ deltaX: 12.5, deltaY: -4 })).toEqual({ kind: 'pan', dx: 12.5, dy: -4 });
  });

  it('zooms at once on a trackpad pinch (ctrl + small deltas)', () => {
    const intent = wheel({ deltaY: -3.2, ctrlKey: true });
    expect(intent.kind).toBe('zoom');
    if (intent.kind === 'zoom') {
      expect(intent.smooth).toBe(false);
      expect(intent.factor).toBeGreaterThan(1);
    }
  });

  it('zooms in eased 20% steps on a ⌘/Ctrl mouse wheel notch', () => {
    const intent = wheel({ deltaY: 100, metaKey: true });
    expect(intent).toEqual({ kind: 'zoom', factor: 1 / 1.2, smooth: true });
    const lines = wheel({ deltaY: -3, deltaMode: 1, ctrlKey: true });
    expect(lines.kind === 'zoom' && lines.smooth).toBe(true);
  });

  it('turns Shift + mouse wheel sideways and scales line deltas', () => {
    expect(wheel({ deltaY: 100, shiftKey: true })).toEqual({ kind: 'pan', dx: 100, dy: 0 });
    expect(wheel({ deltaY: 3, deltaMode: 1 })).toEqual({ kind: 'pan', dx: 0, dy: 48 });
  });
});

describe('fitRect', () => {
  it('centres a rect inside the insets at the largest zoom that fits', () => {
    const rect = { x: 100, y: 100, width: 400, height: 200 };
    const insets = { top: 60, right: 20, bottom: 60, left: 80 };
    const view = fitRect(rect, stage, { insets, pad: 0, maxZoom: 4 });
    // Room is 900 × 480: width-limited at 2.25, centred vertically.
    expect(view.zoom).toBeCloseTo(2.25);
    const left = rect.x * view.zoom + view.x;
    const top = rect.y * view.zoom + view.y;
    expect(left).toBeCloseTo(80);
    expect(top).toBeCloseTo(60 + (480 - 200 * 2.25) / 2);
  });

  it('caps the zoom for small things', () => {
    const view = fitRect({ x: 0, y: 0, width: 50, height: 50 }, stage, { maxZoom: 1.5 });
    expect(view.zoom).toBe(1.5);
  });

  it('round-trips with visibleRect', () => {
    const rect = { x: -300, y: 50, width: 1000, height: 600 };
    const view = fitRect(rect, stage, { pad: 0, maxZoom: 5 });
    const seen = visibleRect(view, stage);
    expect(seen.width).toBeCloseTo(1000);
    expect(seen.x).toBeCloseTo(-300);
  });

  it('centres the rect in the safe area with padding, by the tighter side', () => {
    const rect = { x: 0, y: 0, width: 1000, height: 200 };
    const view = fitRect(rect, wide, { pad: 50, maxZoom: 5 });
    // Width is the tighter side: (1200 - 100) / 1000.
    expect(view.zoom).toBeCloseTo(1.1);
    const onScreen = screenRect(rect, view);
    expect(onScreen.x).toBeCloseTo(50);
    expect(onScreen.x + onScreen.width).toBeCloseTo(1150);
    expect(onScreen.y + onScreen.height / 2).toBeCloseTo(400);
  });

  it('fits a tall slide by height and keeps its aspect', () => {
    const rect = { x: 100, y: 100, width: 200, height: 800 };
    const view = fitRect(rect, wide, { pad: 40, maxZoom: 5 });
    const onScreen = screenRect(rect, view);
    expect(onScreen.height).toBeCloseTo(720);
    expect(onScreen.width / onScreen.height).toBeCloseTo(0.25);
  });

  it('keeps the caption and bar insets clear', () => {
    const rect = { x: 0, y: 0, width: 400, height: 400 };
    const view = fitRect(rect, wide, { insets: PRESENT_INSETS, pad: 0, maxZoom: 5 });
    const onScreen = screenRect(rect, view);
    expect(onScreen.y).toBeGreaterThanOrEqual(PRESENT_INSETS.top - 0.01);
    expect(onScreen.y + onScreen.height).toBeLessThanOrEqual(
      wide.height - PRESENT_INSETS.bottom + 0.01,
    );
  });

  it('honours the per-slide scale and the zoom limits', () => {
    const rect = { x: 0, y: 0, width: 1000, height: 500 };
    const fit = fitRect(rect, wide, { pad: 0, maxZoom: 5 });
    expect(fitRect(rect, wide, { pad: 0, maxZoom: 5, scale: 2 }).zoom).toBeCloseTo(fit.zoom * 2);
    expect(fitRect({ x: 0, y: 0, width: 10, height: 10 }, wide, { maxZoom: 1.6 }).zoom).toBe(1.6);
    expect(fitRect({ x: 0, y: 0, width: 1e6, height: 1e6 }, wide, { minZoom: 0.1 }).zoom).toBe(0.1);
  });

  it('scales its padding with the wide and lets insets give way on a small one', () => {
    expect(autoPad({ width: 1600, height: 1000 })).toBe(60);
    expect(autoPad({ width: 300, height: 200 })).toBe(24);
    expect(autoPad({ width: 4000, height: 3000 })).toBe(96);
    const small = safeArea({ width: 320, height: 240 }, PRESENT_INSETS);
    expect(small.height).toBeCloseTo(240 * 0.75);
    expect(safeArea(wide, NO_INSETS)).toEqual({ x: 0, y: 0, width: 1200, height: 800 });
  });
});

describe('visibleRect', () => {
  it('is the inverse of fitting with no padding', () => {
    const view = { x: -300, y: 120, zoom: 0.5 };
    const seen = visibleRect(view, wide);
    expect(screenRect(seen, view)).toEqual({ x: 0, y: 0, width: 1200, height: 800 });
  });
});

describe('flyPath', () => {
  it('starts and ends exactly on the two views', () => {
    const from = { x: 0, y: 0, zoom: 1 };
    const to = { x: -2400, y: -900, zoom: 1.2 };
    const path = flyPath(from, to, wide);
    expect(path.at(0)).toEqual(from);
    expect(path.at(1)).toEqual(to);
  });

  it('zooms out to travel far and back in to land', () => {
    const from = { x: 0, y: 0, zoom: 1 };
    const to = { x: -6000, y: 0, zoom: 1 };
    const path = flyPath(from, to, wide);
    const mid = path.at(0.5);
    expect(mid.zoom).toBeLessThan(0.6);
    // The world point at the screen's centre moves monotonically toward the target.
    const centre = (v: { x: number; zoom: number }) => (600 - v.x) / v.zoom;
    const samples = [0, 0.25, 0.5, 0.75, 1].map((t) => centre(path.at(t)));
    for (let i = 1; i < samples.length; i += 1)
      expect(samples[i]!).toBeGreaterThan(samples[i - 1]!);
  });

  it('zooms in place when the centre does not move', () => {
    const from = { x: 0, y: 0, zoom: 1 };
    const to = { x: -600, y: -400, zoom: 2 };
    const mid = flyPath(from, to, wide).at(0.5);
    expect((600 - mid.x) / mid.zoom).toBeCloseTo(600);
    expect(mid.zoom).toBeGreaterThan(1);
    expect(mid.zoom).toBeLessThan(2);
  });

  it('takes longer for longer flights, within comfortable bounds', () => {
    const from = { x: 0, y: 0, zoom: 1 };
    const near = flyPath(from, { x: -50, y: 0, zoom: 1 }, wide).duration;
    const far = flyPath(from, { x: -20000, y: 0, zoom: 1 }, wide).duration;
    expect(near).toBe(360);
    expect(far).toBeGreaterThan(near);
    expect(far).toBeLessThanOrEqual(1100);
    expect(flyPath(from, from, wide).duration).toBe(360);
  });
});

describe('interpolateViewport', () => {
  const from: Viewport = { x: 0, y: 0, zoom: 0.5 };
  const to: Viewport = { x: -400, y: -100, zoom: 2 };
  it('starts and ends exactly on the endpoints', () => {
    expect(interpolateViewport(from, to, 0, stage)).toEqual(from);
    expect(interpolateViewport(from, to, 1, stage)).toEqual(to);
  });

  it('moves zoom in log space', () => {
    expect(interpolateViewport(from, to, 0.5, stage).zoom).toBeCloseTo(1);
  });
});

describe('animateViewport', () => {
  it('steps through frames to the target and can be cancelled', () => {
    let time = 0;
    const queue: ((t: number) => void)[] = [];
    const frames: Viewport[] = [];
    let done = false;
    const cancel = animateViewport(
      { x: 0, y: 0, zoom: 1 },
      { x: 100, y: 50, zoom: 2 },
      (view) => frames.push(view),
      {
        stage,
        duration: 100,
        now: () => time,
        frame: (callback) => queue.push(callback),
        cancelFrame: () => {},
        onDone: () => {
          done = true;
        },
      },
    );
    const tick = (at: number) => {
      time = at;
      queue.shift()?.(at);
    };
    tick(50);
    expect(frames).toHaveLength(1);
    expect(frames[0]!.zoom).toBeGreaterThan(1);
    expect(frames[0]!.zoom).toBeLessThan(2);
    tick(120);
    expect(frames[frames.length - 1]).toEqual({ x: 100, y: 50, zoom: 2 });
    expect(done).toBe(true);
    expect(queue).toHaveLength(0);
    cancel();

    const stopped: Viewport[] = [];
    const queue2: ((t: number) => void)[] = [];
    const stop = animateViewport(
      { x: 0, y: 0, zoom: 1 },
      { x: 10, y: 0, zoom: 1 },
      (v) => stopped.push(v),
      {
        stage,
        duration: 100,
        now: () => 0,
        frame: (callback) => queue2.push(callback),
        cancelFrame: () => queue2.splice(0),
      },
    );
    stop();
    queue2.shift()?.(50);
    expect(stopped).toHaveLength(0);
  });

  it('follows a custom path, like a presentation flight', () => {
    const from: Viewport = { x: 0, y: 0, zoom: 1 };
    const to: Viewport = { x: -6000, y: 0, zoom: 1 };
    const fly = flyPath(from, to, wide);
    const queue: ((t: number) => void)[] = [];
    const frames: Viewport[] = [];
    animateViewport(from, to, (view) => frames.push(view), {
      stage: wide,
      duration: fly.duration,
      easing: (t) => t,
      path: fly.at,
      now: () => 0,
      frame: (callback) => queue.push(callback),
      cancelFrame: () => {},
    });
    queue.shift()?.(fly.duration / 2);
    expect(frames[0]).toEqual(fly.at(0.5));
    queue.shift()?.(fly.duration);
    expect(frames[frames.length - 1]).toEqual(to);
  });

  it('applies at once when there is nothing to animate', () => {
    const seen: Viewport[] = [];
    animateViewport({ x: 1, y: 2, zoom: 1 }, { x: 1, y: 2, zoom: 1 }, (v) => seen.push(v), {
      stage,
    });
    expect(seen).toEqual([{ x: 1, y: 2, zoom: 1 }]);
  });
});

describe('CameraHistory', () => {
  const a = { x: 0, y: 0, zoom: 1 };
  const b = { x: 200, y: 0, zoom: 1 };
  const c = { x: 0, y: 300, zoom: 0.5 };
  it('goes back and forward between jumps', () => {
    const history = new CameraHistory();
    expect(history.canBack).toBe(false);
    history.jump(a, b);
    history.jump(b, c);
    expect(history.back(c)).toEqual(b);
    expect(history.back(b)).toEqual(a);
    expect(history.back(a)).toBeNull();
    expect(history.forward(a)).toEqual(b);
    expect(history.forward(b)).toEqual(c);
    expect(history.canForward).toBe(false);
  });

  it('treats a manual pan since the last jump as a stop to come back to', () => {
    const history = new CameraHistory();
    history.jump(a, b);
    const panned = { x: 260, y: 40, zoom: 1 };
    expect(history.back(panned)).toEqual(b);
    expect(history.forward(b)).toEqual(panned);
  });

  it('drops the forward trail on a new jump and ignores no-op jumps', () => {
    const history = new CameraHistory();
    history.jump(a, b);
    history.jump(b, c);
    history.back(c);
    history.jump(b, a);
    expect(history.canForward).toBe(false);
    expect(history.back(a)).toEqual(b);
    history.jump(b, b);
    expect(history.back(b)).toEqual(a);
  });

  it('keeps a bounded number of stops', () => {
    const history = new CameraHistory(5);
    for (let i = 0; i < 20; i++) history.jump({ x: i, y: 0, zoom: 1 }, { x: i + 1, y: 0, zoom: 1 });
    let steps = 0;
    let at: Viewport = { x: 20, y: 0, zoom: 1 };
    for (let next = history.back(at); next; next = history.back(at)) {
      at = next;
      steps++;
    }
    expect(steps).toBe(4);
  });
});
