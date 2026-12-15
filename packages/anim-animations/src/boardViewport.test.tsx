import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Frame, ProblemPlugin } from '@linear-anim/runtime';
import { curatedPlugins } from './index';
import { importedPlugins } from './imported';
import { prepPlugins } from './imported/prep';

/**
 * No board may draw outside its own SVG viewport.
 *
 * An `<svg>` clips at its viewBox, silently and at every zoom level, so a board
 * whose geometry runs past the box loses nodes rather than shrinking to show
 * them. That is how every `circleLayout`/`layeredLayout` graph lost its bottom
 * row: the helpers lay out on 352×286 while GraphBoard's box defaulted to
 * 300×220. This walks the real frames of every plugin and fails on the geometry
 * itself, so a new board (or a layout helper resized in isolation) cannot
 * reintroduce it.
 */

type Box = { minX: number; minY: number; maxX: number; maxY: number };

/** Slack for stroke width and text metrics happy-dom cannot measure. */
const TOLERANCE = 1.5;

function grow(box: Box, x: number, y: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  box.minX = Math.min(box.minX, x);
  box.minY = Math.min(box.minY, y);
  box.maxX = Math.max(box.maxX, x);
  box.maxY = Math.max(box.maxY, y);
}

function num(el: Element, name: string): number {
  return Number.parseFloat(el.getAttribute(name) ?? '');
}

/**
 * Coordinate pairs of a path. Only plain absolute draws are read: arcs carry
 * radii and flags among their numbers, and relative commands are offsets, not
 * points — measuring either as a coordinate invents overflow that isn't there.
 */
function pathPoints(d: string): [number, number][] {
  if (/[aAhHvVsStTqQcCmMlLzZ]/.test(d.replace(/[MLQCTSZ]/g, ''))) return [];
  const numbers = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    points.push([numbers[i] as number, numbers[i + 1] as number]);
  }
  return points;
}

/** `translate(x[, y])` from a transform attribute or an inline style (px). */
function translateOf(el: Element): [number, number] {
  let x = 0;
  let y = 0;
  for (const source of [el.getAttribute('transform'), el.getAttribute('style')]) {
    const m = /translate\(\s*(-?[\d.]+)(?:px)?(?:[\s,]+(-?[\d.]+)(?:px)?)?\s*\)/.exec(source ?? '');
    if (!m) continue;
    x += Number(m[1]);
    y += Number(m[2] ?? 0);
  }
  return [x, y];
}

/** Summed translation of the groups between an element and its SVG — a node drawn at 0,0 in a placed `<g>`. */
function offsetIn(el: Element, svg: Element): [number, number] {
  let x = 0;
  let y = 0;
  for (let node = el.parentElement; node && node !== svg; node = node.parentElement) {
    const [dx, dy] = translateOf(node);
    x += dx;
    y += dy;
  }
  return [x, y];
}

/** The drawn extent of one SVG, in its own viewBox units. */
function contentBox(svg: Element): Box | null {
  const box: Box = {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  };
  let measured = false;

  for (const el of Array.from(svg.querySelectorAll('circle, line, rect, text, path'))) {
    // Markers and gradients live in their own coordinate system, and a nested
    // <svg> re-frames its children — neither is drawn in this box.
    if (el.closest('defs, marker, symbol, pattern')) continue;
    if (el.closest('svg') !== svg) continue;

    const tag = el.tagName.toLowerCase();
    const [ox, oy] = offsetIn(el, svg);
    const at = (x: number, y: number) => grow(box, x + ox, y + oy);
    if (tag === 'circle') {
      const cx = num(el, 'cx');
      const cy = num(el, 'cy');
      const r = num(el, 'r') || 0;
      at(cx - r, cy - r);
      at(cx + r, cy + r);
      measured = true;
    } else if (tag === 'line') {
      at(num(el, 'x1'), num(el, 'y1'));
      at(num(el, 'x2'), num(el, 'y2'));
      measured = true;
    } else if (tag === 'rect') {
      const x = num(el, 'x') || 0;
      const y = num(el, 'y') || 0;
      at(x, y);
      at(x + (num(el, 'width') || 0), y + (num(el, 'height') || 0));
      measured = true;
    } else if (tag === 'text') {
      // Only the anchor point: happy-dom has no text metrics, and a label that
      // starts inside the box but overhangs it is not the failure being hunted.
      at(num(el, 'x'), num(el, 'y'));
      measured = true;
    } else {
      for (const [x, y] of pathPoints(el.getAttribute('d') ?? '')) {
        at(x, y);
        measured = true;
      }
    }
  }

  return measured ? box : null;
}

function parseViewBox(svg: Element): Box | null {
  const raw = svg.getAttribute('viewBox');
  if (!raw) return null;
  const parts = raw
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || parts.some((value) => !Number.isFinite(value))) return null;
  const [x, y, w, h] = parts as [number, number, number, number];
  if (w <= 0 || h <= 0) return null;
  return { minX: x, minY: y, maxX: x + w, maxY: y + h };
}

/** Frames worth rendering: the setup, a middle step and the result. */
function sampleFrames<S>(frames: Frame<S>[]): Frame<S>[] {
  if (frames.length === 0) return [];
  const picks = new Set([0, Math.floor(frames.length / 2), frames.length - 1]);
  return [...picks].map((index) => frames[index] as Frame<S>);
}

function clippedBoards(plugin: ProblemPlugin<any, any>): string[] {
  const problems: string[] = [];
  for (const input of plugin.inputs) {
    let frames: Frame<unknown>[];
    try {
      frames = plugin.record(input.value);
    } catch {
      // Recording failures are another test's business.
      continue;
    }
    for (const frame of sampleFrames(frames)) {
      let markup: string;
      try {
        markup = renderToStaticMarkup(<plugin.View frame={frame} />);
      } catch {
        continue;
      }
      if (!markup.includes('<svg')) continue;
      const host = document.createElement('div');
      host.innerHTML = markup;
      for (const svg of Array.from(host.querySelectorAll('svg'))) {
        const view = parseViewBox(svg);
        const content = view && contentBox(svg);
        if (!view || !content) continue;
        const over = [
          content.minX < view.minX - TOLERANCE &&
            `left by ${(view.minX - content.minX).toFixed(1)}`,
          content.minY < view.minY - TOLERANCE && `top by ${(view.minY - content.minY).toFixed(1)}`,
          content.maxX > view.maxX + TOLERANCE &&
            `right by ${(content.maxX - view.maxX).toFixed(1)}`,
          content.maxY > view.maxY + TOLERANCE &&
            `bottom by ${(content.maxY - view.maxY).toFixed(1)}`,
        ].filter((entry): entry is string => typeof entry === 'string');
        if (over.length > 0) {
          problems.push(
            `${plugin.meta.id} · ${input.id} · ${frame.move.type}: overflows ${over.join(', ')} (viewBox ${svg.getAttribute('viewBox')})`,
          );
        }
      }
    }
  }
  return problems;
}

describe('board viewports', () => {
  const groups: [string, ProblemPlugin<any, any>[]][] = [
    ['curated', curatedPlugins],
    ['imported', importedPlugins],
    ['prep', prepPlugins],
  ];

  for (const [name, plugins] of groups) {
    it(`draws every ${name} board inside its own viewBox`, () => {
      const problems = plugins.flatMap(clippedBoards);
      expect(problems).toEqual([]);
    }, 60_000);
  }
});
