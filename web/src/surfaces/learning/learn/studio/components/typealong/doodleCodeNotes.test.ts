import { describe, expect, it } from 'vitest';
import type { ScribbleSpec } from '../../notebook/scribble/spec/scribbleSpec';
import { doodleLineNotes, inferCodeRole } from './doodleCodeNotes';

const GO =
  'func f(nums []int) int {\n\tbest := 0\n\tfor _, n := range nums {\n\t\tif n > best {\n\t\t\tbest = n\n\t\t}\n\t}\n\treturn best\n}';

const spec = {
  itemId: 'x',
  title: 't',
  kicker: 'k',
  steps: [
    {
      id: 'code',
      label: 'code',
      title: 'code',
      tone: 'blue',
      body: ['b'],
      scene: {
        kind: 'code',
        code: GO,
        cost: { time: 'O(n)', space: 'O(1)' },
        notes: [
          {
            match: 'best := 0',
            note: 'start low',
            tone: 'pink',
            role: 'setup',
            why: 'Nothing seen yet.',
          },
          { match: 'for _, n', note: 'walk', tone: 'blue', role: 'loop', why: 'Each once.' },
          {
            match: 'if n > best',
            note: 'bigger?',
            tone: 'green',
            role: 'compare',
            why: 'Only bigger wins.',
          },
          {
            match: 'return best',
            note: 'answer',
            tone: 'orange',
            role: 'result',
            why: '**Done**.',
          },
        ],
      },
    },
  ],
} as unknown as ScribbleSpec;

describe('doodleLineNotes', () => {
  it('lays each note on the first free line containing its match', () => {
    const notes = doodleLineNotes(spec, GO);
    expect([...notes.keys()]).toEqual([1, 2, 3, 7]);
    expect(notes.get(3)).toMatchObject({ title: 'bigger?', role: 'compare', tone: 'green' });
    expect(notes.get(7)?.detail).toBe('**Done**.');
  });

  it('yields nothing for a source in another language', () => {
    const java =
      'int f(int[] nums) {\n  int best = 0;\n  for (int n : nums) best = Math.max(best, n);\n  return best;\n}';
    expect(doodleLineNotes(spec, java).size).toBe(0);
  });
});

describe('inferCodeRole', () => {
  it.each([
    ['return best', 'result'],
    ['for i := 0; i < n; i++ {', 'loop'],
    ['if root == nil {', 'guard'],
    ['if n > best {', 'branch'],
    ['sort.Ints(nums)', 'sort'],
    ['stack = append(stack, v)', 'push'],
    ['seen[v] = i', 'store'],
    ['count++', 'update'],
    ['seen := map[int]int{}', 'setup'],
  ])('%s → %s', (line, role) => {
    expect(inferCodeRole(line)).toBe(role);
  });
});
