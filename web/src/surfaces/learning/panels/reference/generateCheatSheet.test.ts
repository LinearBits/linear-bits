import { describe, expect, it, vi } from 'vitest';
import type { PatternCard } from '@/content/patterns';

// Deterministic content so the test exercises the builder, not the live corpus.
vi.mock('@/content/patterns', () => ({ patternsForTags: vi.fn() }));
vi.mock('@/content/glossary', () => ({
  GLOSSARY: [
    { term: 'Two Pointers', def: 'Scan with two indices.', tags: ['array', 'two-pointers'] },
    { term: 'Hash Map', def: 'Constant-time average lookup.', tags: ['hashmap'] },
  ],
}));

import { generateCheatSheet } from './generateCheatSheet';
import { patternsForTags } from '@/content/patterns';

const mockPatterns = vi.mocked(patternsForTags);

const fullCard: PatternCard = {
  id: 'sliding-window',
  title: 'Sliding Window',
  idea: 'Maintain a moving window.',
  whenToUse: 'Contiguous subarray problems.',
  complexity: 'O(n) time.',
  realWorld: 'Rate limiting, streaming maxima.',
  interviewTip: 'State the window invariant.',
  pitfall: 'Forgetting to shrink the window.',
  tradeoff: 'Recompute vs incremental update.',
};

// interviewTip is required on PatternCard but treated as optional by the builder;
// an empty string exercises the falsy branch.
const minimalCard: PatternCard = {
  id: 'basic',
  title: 'Basic Pattern',
  idea: 'The core idea.',
  whenToUse: 'When nothing fancier applies.',
  complexity: 'O(1).',
  realWorld: 'Everywhere.',
  interviewTip: '',
};

describe('generateCheatSheet', () => {
  it('renders the title header, tags line, full pattern section, and matching glossary', () => {
    mockPatterns.mockReturnValue([fullCard]);
    const md = generateCheatSheet({ title: 'Longest Substring', tags: ['array'] });

    expect(md.startsWith('# Cheat sheet — Longest Substring')).toBe(true);
    expect(md).toContain('Tags: `array`');

    expect(md).toContain('## Patterns');
    expect(md).toContain('### Sliding Window');
    expect(md).toContain('**Idea.** Maintain a moving window.');
    expect(md).toContain('**Use when.** Contiguous subarray problems.');
    expect(md).toContain('**Complexity.** O(n) time.');
    expect(md).toContain('**Pitfall.** Forgetting to shrink the window.');
    expect(md).toContain('**Tradeoff.** Recompute vs incremental update.');
    expect(md).toContain('**Interview tip.** State the window invariant.');

    // Glossary is filtered by shared tags: 'array' matches Two Pointers, not Hash Map.
    expect(md).toContain('## Glossary');
    expect(md).toContain('- **Two Pointers** — Scan with two indices.');
    expect(md).not.toContain('Hash Map');

    // Always terminates with exactly one trailing newline.
    expect(md.endsWith('\n')).toBe(true);
    expect(md.endsWith('\n\n')).toBe(false);
  });

  it('prepends the primary pattern to the tags and falls back when no cards match', () => {
    mockPatterns.mockReturnValue([]);
    const md = generateCheatSheet({ title: 'X', tags: ['array'], pattern: 'sliding-window' });

    expect(mockPatterns).toHaveBeenCalledWith(['sliding-window', 'array']);
    expect(md).toContain('Tags: `sliding-window`, `array`');
    expect(md).toContain('_No pattern cards matched these tags yet._');
  });

  it('does not duplicate a pattern already present in the tags', () => {
    mockPatterns.mockReturnValue([]);
    const md = generateCheatSheet({
      title: 'X',
      tags: ['sliding-window', 'array'],
      pattern: 'sliding-window',
    });

    expect(md).toContain('Tags: `sliding-window`, `array`');
    expect(mockPatterns).toHaveBeenCalledWith(['sliding-window', 'array']);
  });

  it('omits optional pattern fields and the tags/glossary sections when absent', () => {
    mockPatterns.mockReturnValue([minimalCard]);
    const md = generateCheatSheet({ title: 'T', tags: [] });

    expect(md).toContain('### Basic Pattern');
    expect(md).not.toContain('**Pitfall.**');
    expect(md).not.toContain('**Tradeoff.**');
    expect(md).not.toContain('**Interview tip.**');
    // No tags provided and no pattern -> no Tags line and no Glossary section.
    expect(md).not.toContain('Tags:');
    expect(md).not.toContain('## Glossary');
  });
});
