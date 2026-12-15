import { describe, expect, it } from 'vitest';
import { IMPORTED_DATA } from '../../../../../../../../packages/anim-animations/src/imported/manifest';
import { memoryRoomNotes } from './memoryRoomNotes';

const cases = [
  {
    itemId: 'climbing-stairs',
    pluginId: 'imp-58-climbing-stairs',
    required: ['stairs-base', 'stairs-pair', 'stairs-climb', 'stairs-combine'],
  },
  {
    itemId: 'edit-distance',
    pluginId: 'imp-61-edit-distance',
    required: ['edit-border', 'edit-grid', 'edit-match', 'edit-change'],
  },
  {
    itemId: 'number-of-islands',
    pluginId: 'imp-24-number-of-islands',
    required: ['islands-scan', 'islands-start', 'islands-flood', 'islands-stamp'],
  },
  {
    itemId: 'topological-sort',
    pluginId: 'imp-0-08-topological-sort-with-dfs',
    required: ['topo-scan', 'topo-follow', 'topo-finish', 'topo-reverse'],
  },
] as const;

describe('published memory room Type Along cues', () => {
  for (const { itemId, pluginId, required } of cases) {
    it(`anchors ${itemId} cues to its real Go solution and plugin alias`, () => {
      const source = IMPORTED_DATA.find((entry) => entry.id === pluginId)?.code;
      expect(source).toBeTruthy();
      const notes = memoryRoomNotes(itemId, source ?? '');
      const pluginNotes = memoryRoomNotes(pluginId, source ?? '');
      expect([...pluginNotes.entries()]).toEqual([...notes.entries()]);
      const actual = new Set([...notes.values()].map((note) => note.cue));
      for (const cue of required) expect(actual.has(cue)).toBe(true);
      for (const [line] of notes) expect(source?.split('\n')[line]?.trim()).toBeTruthy();
    });
  }

  it('does not apply a published room to an unrelated problem', () => {
    expect(memoryRoomNotes('unrelated', 'for i := 0; i < n; i++ {').size).toBe(0);
  });

  it('distinguishes a new island from the flood boundary and final count', () => {
    const source =
      IMPORTED_DATA.find((entry) => entry.id === 'imp-24-number-of-islands')?.code ?? '';
    const lines = source.split('\n');
    const cues = [...memoryRoomNotes('number-of-islands', source)].map(([line, note]) => [
      lines[line]?.trim(),
      note.cue,
    ]);
    expect(cues).toEqual(
      expect.arrayContaining([
        ["if grid[r][c] == '1' {", 'islands-start'],
        ["if r < 0 || r >= m || c < 0 || c >= n || grid[r][c] != '1' {", 'islands-stop'],
        ['return cnt', 'islands-result'],
      ]),
    );
  });
});
