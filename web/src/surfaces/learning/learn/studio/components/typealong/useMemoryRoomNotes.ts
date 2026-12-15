import { useEffect, useMemo, useState } from 'react';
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
  const [notesModule, setNotesModule] = useState(loaded);
  const [failed, setFailed] = useState(false);
  const wanted = enabled && !!itemId && source !== undefined;
  const wantsDoodles = wanted && !!itemId && hasDoodleSpec(itemId);
  const [doodle, setDoodle] = useState<{ itemId: string; spec: ScribbleSpec | null } | null>(null);
  const doodleSpec = doodle && doodle.itemId === itemId ? doodle.spec : undefined;
  useEffect(() => {
    if (!wanted || notesModule || loaded) return;
    let live = true;
    loadMemoryRoomNotes().then(
      (module) => {
        if (live) setNotesModule(module);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [wanted, notesModule]);
  useEffect(() => {
    if (!wantsDoodles || !itemId) return;
    let live = true;
    void loadDoodleSpec(itemId).then((spec) => {
      if (live) setDoodle({ itemId, spec });
    });
    return () => {
      live = false;
    };
  }, [itemId, wantsDoodles]);
  return useMemo(() => {
    if (!wanted || !itemId || source === undefined) return NO_NOTES;
    if (wantsDoodles && doodleSpec === undefined) return null;
    if (doodleSpec) {
      const lineNotes = doodleLineNotes(doodleSpec, source);
      if (lineNotes.size) return lineNotes;
    }
    // Another surface may have loaded the tables since this one mounted.
    const notes = notesModule ?? loaded;
    if (!notes) return failed ? NO_NOTES : null;
    const cues = notes.memoryRoomNotes(itemId, source);
    if (!cues.size) return cues;
    const lines = source.split('\n');
    return new Map(
      [...cues].map(([line, cue]) => [line, { ...cue, role: inferCodeRole(lines[line] ?? '') }]),
    );
  }, [doodleSpec, failed, itemId, notesModule, source, wanted, wantsDoodles]);
}
