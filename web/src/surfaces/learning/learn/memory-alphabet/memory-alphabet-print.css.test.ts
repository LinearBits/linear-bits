// @vitest-environment node

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const studio = readFileSync(new URL('./memory-alphabet-studio.css', import.meta.url), 'utf8');
const stories = readFileSync(new URL('./memory-alphabet-stories.css', import.meta.url), 'utf8');

describe('memory alphabet print sheets', () => {
  it('shows the story sheet over the studio rule that hides the page', () => {
    // The studio hides every node while `.ma-studio` is in the DOM, and the
    // story sheet is printed with the studio still mounted (display:none).
    expect(studio).toMatch(/body:has\(\.ma-studio\) \* \{\s*visibility: hidden !important;/);
    expect(stories).toMatch(
      /body\[data-memory-story-print\] \.mas-story-print,\s*body\[data-memory-story-print\] \.mas-story-print \* \{\s*visibility: visible !important;/,
    );
  });
});
