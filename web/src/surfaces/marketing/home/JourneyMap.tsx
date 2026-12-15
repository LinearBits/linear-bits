import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, Check, Flag, Sparkles } from 'lucide-react';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { FREE_ROOM_HREF } from '@/surfaces/account/onboarding/freeRoom';
import { CtaLink } from './landingLinks';
import { HandArrow } from './HandArrow';
import type { JourneyStation, StationArt } from './homeContent';

/* ── station art: small, quiet compositions — the copy carries the claim ── */

function Art({ kind }: { kind: StationArt }) {
  switch (kind) {
    case 'read':
      return (
        <div className="lp-art lp-art--read">
          <span className="lp-art__chip">Easy</span>
          <b>Two Sum</b>
          <i />
          <i />
          <i className="is-short" />
        </div>
      );
    case 'watch':
      return (
        <div className="lp-art lp-art--watch">
          {[2, 7, 11, 15].map((value, index) => (
            <span key={value} style={{ '--i': index } as CSSProperties}>
              {value}
            </span>
          ))}
        </div>
      );
    case 'scene':
      return (
        <div className="lp-art lp-art--scene">
          <img
            src="/assets/landing/two-sum-cabinet-720.webp"
            alt=""
            width={720}
            height={402}
            loading="lazy"
            decoding="async"
          />
        </div>
      );
    case 'code':
      return (
        <div className="lp-art lp-art--code">
          <span>
            <em>int</em> need = target - nums[i];
          </span>
          <span>
            <em>if</em> (seen.containsKey(need))
          </span>
          <span className="is-caret">
            {'  '}
            <em>return</em> …
          </span>
        </div>
      );
    case 'recall':
      return (
        <div className="lp-art lp-art--recall">
          {['today', 'in days', 'in weeks'].map((label, index) => (
            <span key={label} style={{ '--i': index } as CSSProperties}>
              <Check className="h-3 w-3" aria-hidden />
              {label}
            </span>
          ))}
        </div>
      );
    case 'play':
      return (
        <div className="lp-art lp-art--play">
          {Array.from({ length: 12 }, (_, index) => (
            <i key={index} style={{ '--i': index } as CSSProperties} />
          ))}
        </div>
      );
    case 'talk':
      return (
        <div className="lp-art lp-art--talk">
          <span>Why a hash map?</span>
          <span className="is-me">One pass: look up the complement.</span>
        </div>
      );
  }
}

/* ── geometry: one road through every pin, plus the review loop ───────── */

interface Pin {
  x: number;
  y: number;
}

interface Geometry {
  width: number;
  height: number;
  road: string;
  heads: string[];
  loop: { d: string; head: string; labelX: number; labelY: number } | null;
}

function bezierPoint(p0: Pin, c0: Pin, c1: Pin, p1: Pin, t: number): Pin {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * c0.x + 3 * u * t * t * c1.x + t * t * t * p1.x,
    y: u * u * u * p0.y + 3 * u * u * t * c0.y + 3 * u * t * t * c1.y + t * t * t * p1.y,
  };
}

/** A chevron at `at`, pointing along `from → at`. */
function chevron(from: Pin, at: Pin, size = 9): string {
  const angle = Math.atan2(at.y - from.y, at.x - from.x);
  const spread = Math.PI / 5;
  const a = {
    x: at.x - size * Math.cos(angle - spread),
    y: at.y - size * Math.sin(angle - spread),
  };
  const b = {
    x: at.x - size * Math.cos(angle + spread),
    y: at.y - size * Math.sin(angle + spread),
  };
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${at.x.toFixed(1)} ${at.y.toFixed(1)} L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

/**
 * Centre of `node` in `root`'s coordinates from layout offsets, not client
 * rects: the cards slide in on a scroll timeline, and a rect read mid-slide
 * would bend the road toward where the card is passing through.
 */
function layoutCentre(node: HTMLElement, root: HTMLElement): Pin {
  let x = node.offsetWidth / 2;
  let y = node.offsetHeight / 2;
  let current: HTMLElement | null = node;
  while (current && current !== root) {
    x += current.offsetLeft;
    y += current.offsetTop;
    const parent = current.offsetParent as HTMLElement | null;
    if (parent && parent !== root && !root.contains(parent)) break;
    current = parent;
  }
  return { x, y };
}

function measure(root: HTMLElement): Geometry | null {
  const width = root.offsetWidth;
  const height = root.offsetHeight;
  if (width === 0 || height === 0) return null;
  const centre = (node: Element): Pin => layoutCentre(node as HTMLElement, root);
  const pins = Array.from(root.querySelectorAll('[data-pin]')).map(centre);
  if (pins.length < 2) return null;

  let road = `M${pins[0]!.x.toFixed(1)} ${pins[0]!.y.toFixed(1)}`;
  const heads: string[] = [];
  for (let index = 1; index < pins.length; index += 1) {
    const p0 = pins[index - 1]!;
    const p1 = pins[index]!;
    const across = p1.x - p0.x;
    // Side to side: leave and arrive horizontally (an S between columns).
    // Stacked (phones): drop straight down with a soft bend.
    const sideways = Math.abs(across) > 24;
    const reach = Math.max(60, Math.abs(across) * 0.55) * Math.sign(across);
    const bend = Math.max(48, (p1.y - p0.y) * 0.5);
    const c0 = sideways ? { x: p0.x + reach, y: p0.y } : { x: p0.x, y: p0.y + bend };
    const c1 = sideways ? { x: p1.x - reach, y: p1.y } : { x: p1.x, y: p1.y - bend };
    road += ` C${c0.x.toFixed(1)} ${c0.y.toFixed(1)} ${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    const tip = bezierPoint(p0, c0, c1, p1, 0.8);
    const tail = bezierPoint(p0, c0, c1, p1, 0.74);
    heads.push(chevron(tail, tip));
  }

  const loopFrom = root.querySelector('[data-loop="from"]');
  const loopTo = root.querySelector('[data-loop="to"]');
  let loop: Geometry['loop'] = null;
  if (loopFrom && loopTo) {
    const a = centre(loopFrom);
    const b = centre(loopTo);
    // Out into the margin lane, up, and back in: the review loop goes UP the map.
    const lane = Math.min(a.x, b.x) - 64;
    const c0 = { x: lane, y: a.y };
    const c1 = { x: lane, y: b.y };
    const d = `M${a.x.toFixed(1)} ${a.y.toFixed(1)} C${c0.x.toFixed(1)} ${c0.y.toFixed(1)} ${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    const tip = bezierPoint(a, c0, c1, b, 0.97);
    const tail = bezierPoint(a, c0, c1, b, 0.9);
    const mid = bezierPoint(a, c0, c1, b, 0.5);
    loop = { d, head: chevron(tail, tip, 11), labelX: mid.x, labelY: mid.y };
  }

  return { width, height, road, heads, loop };
}

/** Same drawing: a re-measure that moved nothing must not re-render the map. */
function sameGeometry(a: Geometry | null, b: Geometry | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.road === b.road &&
    a.heads.length === b.heads.length &&
    a.heads.every((head, index) => head === b.heads[index]) &&
    a.loop?.d === b.loop?.d &&
    a.loop?.head === b.loop?.head &&
    a.loop?.labelX === b.loop?.labelX &&
    a.loop?.labelY === b.loop?.labelY
  );
}

/* ── the map ──────────────────────────────────────────────────────────── */

export function JourneyMap({
  stations,
  learnEnabled,
  onStart,
}: {
  stations: readonly JourneyStation[];
  learnEnabled: boolean;
  /** The finish line's CTA: start the map at stop 01, Two Sum. */
  onStart: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [geo, setGeo] = useState<Geometry | null>(null);
  const firstMemory = stations.findIndex((station) => station.memory);
  const lastMemory = stations.reduce((last, station, index) => (station.memory ? index : last), -1);
  const hasLoop = firstMemory >= 0 && lastMemory > firstMemory;

  useLayoutEffect(() => {
    const root = mapRef.current;
    if (!root) return;
    let frame = 0;
    const apply = () => {
      const next = measure(root);
      setGeo((previous) => (sameGeometry(previous, next) ? previous : next));
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    };
    apply();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(root);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [stations]);

  // The travellers are SMIL, which ticks on the main thread every frame; they
  // run only while the map is on screen (and never under reduced motion).
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const root = mapRef.current;
    if (!root || reducedMotion) return;
    if (typeof IntersectionObserver === 'undefined') {
      setOnScreen(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setOnScreen(Boolean(entry?.isIntersecting)),
      { root: root.closest('.lp-scroll'), rootMargin: '200px 0px' },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [reducedMotion]);
  const travellers = !reducedMotion && onScreen;

  return (
    <section className="lp-band lp-journey" id="journey" aria-labelledby="lp-journey-title">
      <div className="lp-wrap">
        <header className="lp-sechead lp-sechead--center">
          <p className="lp-kick">How retention works</p>
          <h2 id="lp-journey-title">From first anchor to lasting interview recall — one map.</h2>
          <p className="lp-sechead__lede">
            Every stop lives in one app. The two marked memory are the ones most prep skips, and the
            reason the rest sticks.
          </p>
          <span className="lp-note lp-note--follow" aria-hidden>
            follow the arrows
            <HandArrow variant="down" />
          </span>
        </header>

        <div ref={mapRef} className="lp-journey__map" data-loop={hasLoop ? '' : undefined}>
          {geo ? (
            <svg
              className="lp-journey__svg"
              viewBox={`0 0 ${geo.width.toFixed(0)} ${geo.height.toFixed(0)}`}
              width={geo.width}
              height={geo.height}
              aria-hidden
            >
              <path className="lp-journey__bed" d={geo.road} />
              <path className="lp-journey__road" d={geo.road} pathLength={1} />
              {geo.heads.map((head, index) => (
                <path key={index} className="lp-journey__head" d={head} />
              ))}
              {geo.loop ? (
                <g className="lp-journey__loop">
                  <path d={geo.loop.d} />
                  <path className="lp-journey__loophead" d={geo.loop.head} />
                </g>
              ) : null}
              {/* Travellers: one walks DOWN the road, one climbs UP the review loop. */}
              {travellers ? (
                <>
                  <circle className="lp-journey__runner" r={7}>
                    <animateMotion
                      dur={`${Math.max(8, stations.length * 2)}s`}
                      repeatCount="indefinite"
                      path={geo.road}
                    />
                  </circle>
                  {geo.loop ? (
                    <circle className="lp-journey__climber" r={6}>
                      <animateMotion dur="3.6s" repeatCount="indefinite" path={geo.loop.d} />
                    </circle>
                  ) : null}
                </>
              ) : null}
            </svg>
          ) : null}
          {geo?.loop ? (
            <span
              className="lp-note lp-note--loop"
              style={{ left: geo.loop.labelX, top: geo.loop.labelY } as CSSProperties}
              aria-hidden
            >
              ↑ review loop
              <small>back to the picture until it sticks</small>
            </span>
          ) : null}

          <ol className="lp-journey__stops">
            {stations.map((station, index) => (
              <li
                key={station.id}
                className="lp-stop"
                data-side={index % 2 === 0 ? 'left' : 'right'}
                data-memory={station.memory ? '' : undefined}
                style={{ '--i': index } as CSSProperties}
              >
                <article className="lp-stop__card" aria-labelledby={`lp-stop-${station.id}`}>
                  <span className="lp-stop__pin" data-pin aria-hidden>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {station.memory && index === firstMemory && hasLoop ? (
                    <span className="lp-stop__loopdot" data-loop="to" aria-hidden />
                  ) : null}
                  {station.memory && index === lastMemory && hasLoop ? (
                    <span className="lp-stop__loopdot" data-loop="from" aria-hidden />
                  ) : null}
                  <div className="lp-stop__copy">
                    <p className="lp-stop__verb">
                      {station.memory ? <Sparkles className="h-3.5 w-3.5" aria-hidden /> : null}
                      {station.verb}
                      {station.memory ? <span className="lp-stop__flag">memory</span> : null}
                    </p>
                    <h3 id={`lp-stop-${station.id}`}>{station.title}</h3>
                    <p>{station.body}</p>
                    <CtaLink
                      href={station.link.href}
                      className="lp-stop__link"
                      ariaLabel={station.link.label}
                    >
                      {station.link.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </CtaLink>
                  </div>
                  <Art kind={station.art} />
                </article>
                <span className="lp-note lp-stop__note" aria-hidden>
                  {station.note}
                </span>
              </li>
            ))}
          </ol>

          <div className="lp-journey__end">
            <span className="lp-journey__flag" data-pin aria-hidden>
              <Flag className="h-5 w-5" />
            </span>
            <p className="lp-journey__endcopy">
              <span className="lp-kick">Finish line</span>
              <b>Interview day — and the pattern is still there.</b>
            </p>
            {learnEnabled ? (
              <CtaLink
                href={FREE_ROOM_HREF}
                className="lp-btn lp-btn--cta"
                ariaLabel="Start at stop 01 with Two Sum"
                onClick={onStart}
              >
                Start at stop 01 <ArrowRight className="h-4 w-4" aria-hidden />
              </CtaLink>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
