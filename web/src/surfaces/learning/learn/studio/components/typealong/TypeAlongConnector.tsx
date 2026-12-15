/**
 * ta-connector — the hybrid edge. A single accent connector drawn from the
 * floating guide block to the END of the active code line (EOL / last glyph),
 * tracking as the learner moves. Makes the annotated-picture connection literal.
 *
 * SVG overlay over the session canvas; measures both anchors relative to the
 * canvas container. Supports guide-on-right (overlay) and guide-on-left layouts.
 * Purely decorative: `pointer-events: none`; motion no-ops under reduced motion.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useEchoSelection } from '@/store/patterns/echoSession';
import { useTypeAlongSessionSelector } from '@/store/typealong/typeAlongSession';

/** 1-based line of `cursor` — `source.slice(0, cursor).split('\n').length`, without allocating. */
function lineNumberAt(source: string, cursor: number): number {
  let line = 1;
  const end = Math.min(cursor, source.length);
  for (let i = 0; i < end; i++) if (source[i] === '\n') line++;
  return line;
}

/** Rightmost glyph on the line (EOL marker or last char) — not the caret. */
export function lineEndAnchor(line: HTMLElement): HTMLElement {
  const eol = line.querySelector<HTMLElement>('.tal-ch--eol');
  if (eol) return eol;
  const chars = line.querySelectorAll<HTMLElement>('.tal-code > span');
  for (let i = chars.length - 1; i >= 0; i--) {
    const ch = chars[i]!;
    // Skip empty / zero-width nodes; keep the last real glyph of the line.
    if (ch.textContent?.length) return ch;
  }
  return line.querySelector<HTMLElement>('.tal-code') ?? line;
}

interface ConnectorGeometry {
  path: string;
  tail: { x: number; y: number };
  head: { x: number; y: number };
  /** Active section kind, so the edge can be tinted to match its band. */
  kind: string | null;
  /** Arrow tip direction — rtl when the guide floats on the right. */
  dir: 'ltr' | 'rtl';
}

export function TypeAlongConnector({
  sessionId,
  containerRef,
}: {
  sessionId: string;
  containerRef: RefObject<HTMLElement | null>;
}) {
  const selection = useEchoSelection(sessionId);
  // Primitive slices, so ordinary keystrokes on the same line skip this node.
  const activeLine = useTypeAlongSessionSelector(sessionId, (s) =>
    s ? lineNumberAt(s.state.source, s.state.cursor) : 0,
  );
  const done = useTypeAlongSessionSelector(sessionId, (s) => s?.state.done ?? false);
  const [geo, setGeo] = useState<ConnectorGeometry | null>(null);
  const selectionRef = useRef(selection);
  const scheduleRef = useRef<() => void>(() => undefined);
  selectionRef.current = selection;

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || done) {
      setGeo(null);
      return;
    }

    let raf = 0;
    let ro: ResizeObserver | null = null;
    let observedGuide: Element | null = null;
    const measure = () => {
      // Prefer the floating echoes / block card edge; fall back to map / head.
      const src =
        container.querySelector<HTMLElement>('.tal-guide__echoes') ??
        container.querySelector<HTMLElement>('.tal-guide__desc') ??
        container.querySelector<HTMLElement>('.tal-guide__head') ??
        container.querySelector<HTMLElement>('.tal-map__item--active');
      if (ro && src !== observedGuide) {
        if (observedGuide) ro.unobserve(observedGuide);
        if (src) ro.observe(src);
        observedGuide = src;
      }
      // A pinned echo section beats the caret's active band — the arrow should
      // land on the block the learner just clicked to explore.
      const currentSelection = selectionRef.current;
      const picked =
        currentSelection.section != null
          ? container.querySelector<HTMLElement>(
              `.tal-node--code [data-sec="${currentSelection.section}"]`,
            )
          : null;
      const line =
        picked?.querySelector<HTMLElement>('.tal-line--active') ??
        picked?.querySelector<HTMLElement>('.tal-line') ??
        picked ??
        container.querySelector<HTMLElement>('.tal-node--code .tal-line--active') ??
        container.querySelector<HTMLElement>('.tal-node--code .tal-sec--active') ??
        container.querySelector<HTMLElement>('.tal-node--code .tal-sec');
      if (!src || !line) {
        setGeo(null);
        return;
      }
      // Always land on the END of the line text — never the caret (often at col 0).
      const endEl = lineEndAnchor(line);

      const c = container.getBoundingClientRect();
      const s = src.getBoundingClientRect();
      const t = endEl.getBoundingClientRect();
      const lineRect = line.getBoundingClientRect();
      const clampY = (y: number) => Math.max(c.top + 8, Math.min(c.bottom - 8, y));

      // Guide on the right (overlay): edge leaves the card's left face → line end.
      // Guide on the left: edge leaves the card's right face → line end.
      const guideOnRight = s.left + s.width * 0.35 > lineRect.left + lineRect.width * 0.5;
      const y1 = clampY(s.top + Math.min(s.height * 0.38, 28)) - c.top;
      const y2 = clampY(t.top + t.height / 2) - c.top;
      // Tip kisses the right edge of the last glyph / EOL marker.
      const endX = t.right - c.left;

      let x1: number;
      let x2: number;
      let dir: 'ltr' | 'rtl';
      if (guideOnRight) {
        x1 = s.left - c.left;
        x2 = endX;
        dir = 'rtl';
        if (x1 - x2 < 20) {
          setGeo(null);
          return;
        }
      } else {
        x1 = s.right - c.left;
        x2 = endX;
        dir = 'ltr';
        if (x2 - x1 < 20) {
          setGeo(null);
          return;
        }
      }

      const span = Math.abs(x2 - x1);
      const dx = Math.max(40, span * 0.42);
      const path =
        dir === 'rtl'
          ? `M ${x1} ${y1} C ${x1 - dx} ${y1}, ${x2 + dx} ${y2}, ${x2} ${y2}`
          : `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

      const band =
        picked ?? container.querySelector<HTMLElement>('.tal-node--code .tal-sec--active');
      const next: ConnectorGeometry = {
        path,
        tail: { x: x1, y: y1 },
        head: { x: x2, y: y2 },
        kind: band?.dataset.kind ?? src.dataset.kind ?? null,
        dir,
      };
      setGeo((previous) =>
        previous?.path === next.path && previous.kind === next.kind && previous.dir === next.dir
          ? previous
          : next,
      );
    };

    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    ro?.observe(container);
    scheduleRef.current = schedule;
    schedule();
    // Scroll does not bubble: capture hears the code and guide scrollers inside.
    container.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule);

    return () => {
      scheduleRef.current = () => undefined;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      container.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
    };
  }, [containerRef, done]);

  useLayoutEffect(() => {
    scheduleRef.current();
  }, [activeLine, selection.section, selection.tick]);

  if (!geo) return null;

  const tip =
    geo.dir === 'rtl'
      ? `M ${geo.head.x + 8} ${geo.head.y - 4.5} L ${geo.head.x} ${geo.head.y} L ${geo.head.x + 8} ${geo.head.y + 4.5}`
      : `M ${geo.head.x - 8} ${geo.head.y - 4.5} L ${geo.head.x} ${geo.head.y} L ${geo.head.x - 8} ${geo.head.y + 4.5}`;

  return (
    <svg
      className="tal-connector"
      {...(geo.kind ? { 'data-kind': geo.kind } : {})}
      data-dir={geo.dir}
      aria-hidden
      focusable="false"
    >
      <path className="tal-connector__halo" d={geo.path} />
      <path className="tal-connector__line" d={geo.path} />
      <circle className="tal-connector__tail" cx={geo.tail.x} cy={geo.tail.y} r={3.5} />
      <circle className="tal-connector__tail-ring" cx={geo.tail.x} cy={geo.tail.y} r={6} />
      <path className="tal-connector__head" d={tip} />
    </svg>
  );
}
