import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readCssBundle(url: URL): string {
  return readFileSync(url, 'utf8').replace(
    /^\s*@import\s+['"](\.\/[^'"]+)['"];\s*$/gm,
    (_m, rel: string) => readCssBundle(new URL(rel, url)),
  );
}

const css = readCssBundle(
  new URL('../../../../../../styles/typealong.css', import.meta.url),
).replace(/\/\*[\s\S]*?\*\//g, '');

/** Every declaration block whose selector list names `selector` exactly. */
function blocksFor(selector: string): string[] {
  const blocks: string[] = [];
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1]!.split(',').map((part) => part.trim().replace(/\s+/g, ' '));
    if (selectors.includes(selector)) blocks.push(match[2]!);
  }
  return blocks;
}

const opacityOf = (selector: string) =>
  blocksFor(selector)
    .map((body) => /opacity:\s*([\d.]+)/.exec(body)?.[1])
    .filter(Boolean);

describe('Focus Spotlight dims memory room cues with the code', () => {
  it('dims every cue to the same tint as an inactive line', () => {
    expect(opacityOf('.tal-root[data-spotlight] .tal-memory-note')).toEqual(
      opacityOf('.tal-root[data-spotlight] .tal-line'),
    );
    expect(opacityOf('.tal-root[data-spotlight] .tal-line')).toEqual(['0.22']);
  });

  it("keeps the active line's own cue lit, and the next line's cue at the context tint", () => {
    expect(
      opacityOf('.tal-root[data-spotlight] .tal-memory-note:has(+ .tal-line--active)'),
    ).toEqual(['1']);
    expect(opacityOf(".tal-root[data-spotlight='2'] .tal-line--active + .tal-memory-note")).toEqual(
      ['0.6'],
    );
  });
});
