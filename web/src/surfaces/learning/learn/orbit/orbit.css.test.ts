// @vitest-environment node

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readCssBundle(url: URL): string {
  return readFileSync(url, 'utf8').replace(
    /^\s*@import\s+['"](\.\/[^'"]+)['"];\s*$/gm,
    (_m, rel: string) => readCssBundle(new URL(rel, url)),
  );
}

const css = readCssBundle(new URL('./orbit.css', import.meta.url));

describe('orbit.css chip vs label', () => {
  it('keeps the count chip compact and paints the word as a raised 3D label', () => {
    expect(css).toMatch(
      /\.orb-tool--chip\s*\{[\s\S]*?width:\s*auto;[\s\S]*?font-size:\s*var\(--fs-2xs/,
    );
    expect(css).toMatch(/\.orb-tool--label\s*\{[\s\S]*?height:\s*2\.2rem;[\s\S]*?0 3px 0 /);
    expect(css).toMatch(/\.orb-tool--label:hover[\s\S]*?transform:\s*translateY\(-2px\)/);
  });
});
