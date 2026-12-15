import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Frame, ProblemPlugin } from '@linear-anim/runtime';
import manifest from '../manifest.json';
import { loadAnimation } from './registry';

/**
 * Catalog-wide replay contract: every problem animation, on every sample input,
 * plays as a walk a learner can follow. A failure names the animation and input.
 */

const GARBAGE = /\bundefined\b|\bNaN\b|\[object Object\]/;
/** A TypeScript non-null `!` leaked into board text: "dp[i]! = 3" reads as "not equal". */
const LEAKED_BANG = /\]!(?=[\s=.,;)]|$)/;
const ids = (manifest.animations as { id: string }[]).map((animation) => animation.id);

function problems(plugin: ProblemPlugin<any, any>, frames: Frame<any>[]): string[] {
  const out: string[] = [];
  const animated = !plugin.meta.static;
  // The replay transport needs somewhere to go: a setup frame, then the result.
  if (animated && frames.length < 2) out.push(`only ${frames.length} frame(s)`);
  frames.forEach((frame, i) => {
    const { caption, note } = frame.move;
    if (!caption.trim()) out.push(`frame ${i}: empty caption`);
    if (!note.trim()) out.push(`frame ${i}: empty note`);
    if (GARBAGE.test(caption) || GARBAGE.test(note)) out.push(`frame ${i}: "${caption}"`);
    const prev = frames[i - 1];
    // A step that repeats the previous narration word for word reads as a stall.
    if (prev && prev.move.caption === caption && prev.move.note === note) {
      out.push(`frame ${i}: repeats frame ${i - 1} ("${caption.slice(0, 60)}")`);
    }
  });
  const last = frames[frames.length - 1]?.move;
  // The last frame is the answer: good for a found/true result, bad for a miss.
  if (animated && last && last.tone !== 'good' && last.tone !== 'bad') {
    out.push(`last frame (${last.type}) has no result tone`);
  }
  return out;
}

describe('animation replay contract', () => {
  let restoreConsoleError = () => {};
  beforeAll(() => {
    const originalConsoleError = console.error.bind(console);
    const spy = vi.spyOn(console, 'error').mockImplementation((...args) => {
      if (
        typeof args[0] === 'string' &&
        args[0].startsWith('Warning: useLayoutEffect does nothing on the server')
      ) {
        return;
      }
      originalConsoleError(...args);
    });
    restoreConsoleError = () => spy.mockRestore();
  });
  afterAll(() => restoreConsoleError());

  it.each(ids)('%s records and renders every input cleanly', async (id) => {
    const plugin = await loadAnimation(id);
    expect(plugin, id).toBeTruthy();
    if (!plugin) return;
    const failures: string[] = [];
    for (const input of plugin.inputs) {
      const frames = plugin.record(input.value);
      failures.push(...problems(plugin, frames).map((p) => `${input.id}: ${p}`));
      frames.forEach((frame, i) => {
        const html = renderToStaticMarkup(
          createElement(plugin.View, {
            frame,
            changedKeys: [],
            selectedNode: null,
            onSelectNode: () => {},
          }),
        );
        const garbage = GARBAGE.exec(html);
        if (garbage) failures.push(`${input.id}: frame ${i} renders "${garbage[0]}"`);
        const text = html.replace(/<[^>]*>/g, '');
        if (LEAKED_BANG.test(text)) failures.push(`${input.id}: frame ${i} shows a stray "]!"`);
      });
    }
    expect(failures).toEqual([]);
  });
});
