import { describe, expect, it } from 'vitest';
import { parseGrammarMarkdown, splitCells, slugify } from './parseGrammarMarkdown';

const SAMPLE = `# The Memory Room Grammar — v2.0

Intro paragraph one
wrapped onto a second line.

---

## 1. Prime Rules

These outrank everything below.

1. **Walkable.** Every room is a believable interior
   that wraps.
2. **One idea per glance.** Short.

## 3. Owners, Beacons & the Free Cast

### 3.1 Owners — the four non-human characters

| Owner | Owns | Note |
| ----- | ---- | ---- |
| **BADGER** 🦡 | DFS — \`dfs(u)\` | a \\| pipe |
| **GIGABYTE** 🦖 | BFS | \`a | b\` inside code |

### Implementation props — furniture that shows the code's shape

- first item
  continued here
  - nested child
  - second child
- second item

- loose third item

\`\`\`yaml
room:
  grammar: v2.0
\`\`\`

> **Find your wheel first**, then the next level.

## 13. QA Checklist

- [ ] **Walkable:** a person could step in.
- [x] **Done:** yes.

## 15. The Retrieval Loop

Body.

---

**Amendment log:**

- **v2.0 (2026-08-19):** the inversion.
  - **Humans own nothing.** really.
- **v1.11 (2026-08-19):** retirements.

_Amendments bump the version header._
`;

describe('parseGrammarMarkdown', () => {
  const grammar = parseGrammarMarkdown(SAMPLE, { path: 'docs/test.md' });

  it('reads the title and version from the H1', () => {
    expect(grammar.title).toBe('The Memory Room Grammar');
    expect(grammar.version).toBe('v2.0');
    expect(grammar.sourcePath).toBe('docs/test.md');
  });

  it('keeps intro blocks before the first section and joins wrapped paragraphs', () => {
    expect(grammar.intro[0]).toEqual({
      kind: 'paragraph',
      text: 'Intro paragraph one wrapped onto a second line.',
    });
    expect(grammar.intro[1]).toEqual({ kind: 'rule' });
  });

  it('numbers sections from their headings and slugs the unnumbered ones', () => {
    const ids = grammar.sections.map((s) => [s.id, s.number, s.level]);
    expect(ids).toEqual([
      ['1', '1', 2],
      ['3', '3', 2],
      ['3-1', '3.1', 3],
      ['implementation-props', null, 3],
      ['13', '13', 2],
      ['15', '15', 2],
      ['amendment-log', null, 2],
    ]);
    expect(grammar.sections[0]!.title).toBe('Prime Rules');
    expect(grammar.sections[2]!.title).toBe('Owners — the four non-human characters');
  });

  it('parses ordered lists with wrapped items', () => {
    const prime = grammar.sections[0]!.blocks;
    expect(prime[0]).toEqual({ kind: 'paragraph', text: 'These outrank everything below.' });
    expect(prime[1]).toEqual({
      kind: 'list',
      ordered: true,
      items: [
        { text: '**Walkable.** Every room is a believable interior that wraps.' },
        { text: '**One idea per glance.** Short.' },
      ],
    });
  });

  it('parses tables, honouring escaped pipes and pipes inside code', () => {
    const owners = grammar.sections[2]!.blocks[0];
    expect(owners).toEqual({
      kind: 'table',
      header: ['Owner', 'Owns', 'Note'],
      rows: [
        ['**BADGER** 🦡', 'DFS — `dfs(u)`', 'a | pipe'],
        ['**GIGABYTE** 🦖', 'BFS', '`a | b` inside code'],
      ],
    });
  });

  it('nests lists by indent, keeps loose items, and reads code and quotes', () => {
    const props = grammar.sections[3]!.blocks;
    expect(props[0]).toEqual({
      kind: 'list',
      ordered: false,
      items: [
        {
          text: 'first item continued here',
          children: [
            {
              kind: 'list',
              ordered: false,
              items: [{ text: 'nested child' }, { text: 'second child' }],
            },
          ],
        },
        { text: 'second item' },
        { text: 'loose third item' },
      ],
    });
    expect(props[1]).toEqual({ kind: 'code', lang: 'yaml', text: 'room:\n  grammar: v2.0' });
    expect(props[2]).toEqual({
      kind: 'quote',
      text: '**Find your wheel first**, then the next level.',
    });
  });

  it('reads checklist items', () => {
    expect(grammar.sections[4]!.blocks[0]).toEqual({
      kind: 'list',
      ordered: false,
      items: [
        { text: '**Walkable:** a person could step in.', checked: false },
        { text: '**Done:** yes.', checked: true },
      ],
    });
  });

  it('splits the amendment log into its own section', () => {
    const log = grammar.sections.find((s) => s.id === 'amendment-log')!;
    expect(log.title).toBe('Amendment log');
    expect(log.blocks[0]!.kind).toBe('list');
    const list = log.blocks[0] as Extract<(typeof log.blocks)[number], { kind: 'list' }>;
    expect(list.items[0]!.children?.[0]).toEqual({
      kind: 'list',
      ordered: false,
      items: [{ text: '**Humans own nothing.** really.' }],
    });
    expect(log.blocks[1]).toEqual({
      kind: 'paragraph',
      text: '_Amendments bump the version header._',
    });
    // §15 keeps its own body and the rule that preceded the log
    const fifteen = grammar.sections.find((s) => s.id === '15')!;
    expect(fifteen.blocks).toEqual([{ kind: 'paragraph', text: 'Body.' }, { kind: 'rule' }]);
  });
});

describe('splitCells', () => {
  it('handles outer pipes, escapes and code', () => {
    expect(splitCells('| a | b \\| c | `x | y` |')).toEqual(['a', 'b | c', '`x | y`']);
  });
});

describe('slugify', () => {
  it('keeps at most six words and strips markdown', () => {
    expect(slugify('Implementation props — furniture that **shows** the code')).toBe(
      'implementation-props-furniture-that-shows-the',
    );
  });
});
