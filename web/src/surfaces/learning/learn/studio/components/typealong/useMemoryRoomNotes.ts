import { useMemo } from 'react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import type { MemoryRoomNote } from './memoryRoomNotes';
import type { ScribbleSpec } from '../../notebook/scribble/spec/scribbleSpec';
import { doodleLineNotes, hasDoodleSpec, inferCodeRole, loadDoodleSpec } from './doodleCodeNotes';

type NotesModule = typeof import('./memoryRoomNotes');

let loaded: NotesModule | null = null;
let loading: Promise<NotesModule> | null = null;

function loadMemoryRoomNotes(): Promise<NotesModule> {
  loading ??= import('./memoryRoomNotes').then(
    (module) => {
      loaded = module;
      return module;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

const memoryRoomNotesQuery = accountQuery<NotesModule>(
  ['learning', 'memory-room-notes-module'],
  () => loadMemoryRoomNotes(),
  { staleTime: Infinity },
);

const NO_NOTES: ReadonlyMap<number, MemoryRoomNote> = new Map();

/**
 * The line notes a source yields, keyed by line. A problem's doodle explainer
 * annotates its Go reference line by line, and those notes win wherever they
 * land on this source; otherwise the memory-room cue tables speak (Arrays,
 * Graphs, DP and a few hand-made sets), each cue with a role read off its
 * line. Both load only once notes are on, so they stay out of every problem
 * panel's chunk. `null` while a first load is in flight; a failed or locked
 * load yields no notes, so the surface falls back to its section notes.
 */
export function useMemoryRoomNotes(
  itemId: string | undefined,
  source: string | undefined,
  enabled: boolean,
): ReadonlyMap<number, MemoryRoomNote> | null {
  const wanted = enabled && !!itemId && source !== undefined;
  const wantsDoodles = wanted && !!itemId && hasDoodleSpec(itemId);
  const notesResult = useAccountQuery(memoryRoomNotesQuery, { enabled: wanted && !loaded });
  const doodleQuery = useMemo(
    () =>
      wantsDoodles && itemId
        ? accountQuery<ScribbleSpec | null>(
            ['learning', 'doodle-spec', itemId],
            () => loadDoodleSpec(itemId).catch(() => null),
            { staleTime: Infinity },
          )
        : null,
    [itemId, wantsDoodles],
  );
  const doodleResult = useAccountQuery(doodleQuery);
  const notesModule = loaded ?? notesResult.data ?? null;
  const doodleSpec =
    wantsDoodles && doodleResult.data !== undefined ? doodleResult.data : undefined;

  return useMemo(() => {
    if (!wanted || !itemId || source === undefined) return NO_NOTES;
    if (wantsDoodles && doodleSpec === undefined) return null;
    if (doodleSpec) {
      const lineNotes = doodleLineNotes(doodleSpec, source);
      if (lineNotes.size) return lineNotes;
    }
    // Another surface may have loaded the tables since this one mounted.
    const notes = notesModule ?? loaded;
    if (!notes) return notesResult.isError ? NO_NOTES : null;
    const cues = notes.memoryRoomNotes(itemId, source);
    if (!cues.size) return cues;
    const lines = source.split('\n');
    return new Map(
      [...cues].map(([line, cue]) => [line, { ...cue, role: inferCodeRole(lines[line] ?? '') }]),
    );
  }, [doodleSpec, itemId, notesModule, notesResult.isError, source, wanted, wantsDoodles]);
}
