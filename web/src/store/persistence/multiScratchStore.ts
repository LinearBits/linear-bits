import { useSyncExternalStore } from 'react';
import {
  BLANK_CODE_STARTERS,
  DEFAULT_SCRATCH_LANG,
  type ScratchLang,
  type ScratchType,
} from '@/store/persistence/scratchTemplates';
import {
  getCanonicalInterviewStub,
  toScratchOptionsFromStub,
} from '@/store/persistence/canonicalInterviewStubs';
import {
  DEFAULT_NOTE_ID,
  defaultWidthsForCount,
  GUEST_SCRATCH_SCOPE,
  noteContent,
  problemStarterCode,
  scratchLangFor,
} from './multiScratch/defaults';
import {
  confirmGuestScratchScope,
  emit,
  getActiveScratch,
  getActiveScratchId,
  getMultiScratches,
  getMultiScratchScope,
  getScratch,
  getVisitScratchNote,
  multiScratchRuntime,
  persistState,
  scratchWithSavedNote,
  subscribeMultiScratches,
  syncDefaultNoteWithLegacy,
} from './multiScratch/state';
import {
  getColumnCount,
  getColumnScratchIds,
  getColumnWidths,
  getStudioFocus,
  setActiveScratchId,
} from './multiScratch/layout';
import type {
  CreateScratchOptions,
  EnsureSnippetScratchOptions,
  ScratchItem,
  ScratchPlacement,
} from './multiScratch/types';

export type {
  CreateScratchOptions,
  EnsureSnippetScratchOptions,
  ScratchExample,
  ScratchItem,
  ScratchLessonBinding,
  ScratchPlacement,
  ScratchSnippetBinding,
} from './multiScratch/types';

export { snippetScratchKey } from './multiScratch/defaults';

export {
  applyAccountSyncedScratches,
  confirmGuestScratchScope,
  flushPendingMultiScratchPersistence,
  getAccountSyncedScratches,
  getActiveScratch,
  getActiveScratchId,
  getMultiScratches,
  getScratch,
  getVisitScratchNote,
  resetMultiScratchesForTests,
  scratchWithSavedNote,
  setMultiScratchScope,
  setVisitScratchNote,
  subscribeScratchSync,
} from './multiScratch/state';

export {
  closeColumn,
  closeOtherScratches,
  closeScratchesToRight,
  getColumnCount,
  getColumnScratches,
  getColumnScratchIds,
  getColumnWidths,
  getSplitScratch,
  getSplitScratchId,
  getStudioFocus,
  moveScratch,
  openInPane,
  reorderScratch,
  resetColumnWidths,
  setActiveScratchId,
  setColumnCount,
  setColumnScratch,
  setColumnWidths,
  setSplitScratchId,
  setStudioFocus,
  swapColumns,
  toggleStudioFocus,
} from './multiScratch/layout';

export {
  downloadScratch,
  exportAllScratchesJson,
  exportScratchFile,
  getRecoverableLegacyScratchCount,
  importScratchesFromJson,
  recoverLegacyScratches,
  SCRATCH_IMPORT_MAX_BYTES,
  SCRATCH_IMPORT_MAX_ITEMS,
} from './multiScratch/transfer';

function columnsWithNewScratch(id: string, placement: ScratchPlacement | undefined): string[] {
  const { columns } = multiScratchRuntime.state;
  const pane = placement?.pane ?? 0;
  if (pane <= 0 || pane >= columns.length) return [id, ...columns.slice(1)];
  const next = [...columns];
  next[pane] = id;
  return next;
}

export function createScratch(
  options: CreateScratchOptions = {},
  placement?: ScratchPlacement,
): ScratchItem {
  const now = Date.now();
  const id = options.id ?? `scratch-${now}-${Math.random().toString(36).slice(2, 7)}`;
  const title =
    options.title ??
    (options.type === 'whiteboard'
      ? 'New Whiteboard'
      : options.type === 'code'
        ? 'New Code Scratch'
        : 'New Note');
  const type = options.type ?? 'code';
  const codeLang = options.codeLang ?? DEFAULT_SCRATCH_LANG;
  const rawContent = options.content ?? (type === 'code' ? BLANK_CODE_STARTERS[codeLang] : '');
  const blockNote = type === 'markdown' && id !== DEFAULT_NOTE_ID;
  const content = blockNote && rawContent ? noteContent(rawContent) : rawContent;

  const newItem: ScratchItem = {
    id,
    title,
    type,
    codeLang,
    content,
    ...(blockNote ? { noteFormat: 'blocks' as const } : {}),
    ...(options.problemId ? { problemId: options.problemId } : {}),
    ...(options.problemTitle ? { problemTitle: options.problemTitle } : {}),
    ...(options.lesson ? { lesson: options.lesson } : {}),
    ...(options.snippet && type === 'code' ? { snippet: options.snippet } : {}),
    ...(options.examples?.length && type === 'code' ? { examples: [...options.examples] } : {}),
    tags: options.tags ? [...options.tags] : [],
    pinned: Boolean(options.pinned),
    createdAt: now,
    updatedAt: now,
  };

  const columns = columnsWithNewScratch(id, placement);
  multiScratchRuntime.state = {
    ...multiScratchRuntime.state,
    scratches: [newItem, ...multiScratchRuntime.state.scratches],
    columns,
    activeId: columns[0]!,
    splitId: columns.length > 1 ? columns[1]! : null,
  };

  persistState();
  emit();
  return newItem;
}

export function updateScratch(
  id: string,
  patch: {
    [K in keyof Omit<ScratchItem, 'id' | 'createdAt'>]?:
      | Omit<ScratchItem, 'id' | 'createdAt'>[K]
      | undefined;
  },
): void {
  const { state } = multiScratchRuntime;
  const idx = state.scratches.findIndex((s) => s.id === id);
  if (idx === -1) return;

  const current = state.scratches[idx]!;
  let patchChanges = false;
  for (const key of Object.keys(patch) as (keyof typeof patch)[]) {
    if (!Object.is(current[key], patch[key])) {
      patchChanges = true;
      break;
    }
  }
  if (!patchChanges) return;
  const merged = {
    ...current,
    ...patch,
    updatedAt: Date.now(),
  } as Record<string, unknown>;
  for (const key of Object.keys(patch)) {
    if (patch[key as keyof typeof patch] === undefined) delete merged[key];
  }
  const updated = merged as unknown as ScratchItem;

  const nextScratches = [...state.scratches];
  nextScratches[idx] = updated;
  multiScratchRuntime.state = { ...state, scratches: nextScratches };

  if (
    id === DEFAULT_NOTE_ID &&
    patch.content !== undefined &&
    multiScratchRuntime.scratchScope !== GUEST_SCRATCH_SCOPE
  ) {
    syncDefaultNoteWithLegacy(patch.content);
  }

  const isTyping = patch.content !== undefined || patch.title !== undefined;
  persistState(!isTyping);
  emit();
}

export function deleteScratch(id: string): boolean {
  const { state } = multiScratchRuntime;
  if (id === DEFAULT_NOTE_ID || state.scratches.length <= 1) return false;
  if (!state.scratches.some((s) => s.id === id)) return false;

  const nextScratches = state.scratches.filter((s) => s.id !== id);
  let nextCols = state.columns.filter((cId) => cId !== id);
  if (nextCols.length === 0) nextCols = [nextScratches[0]!.id];
  multiScratchRuntime.state = {
    ...state,
    scratches: nextScratches,
    columns: nextCols,
    activeId: nextCols[0]!,
    splitId: nextCols.length > 1 ? nextCols[1]! : null,
    columnWidths: defaultWidthsForCount(nextCols.length),
  };

  multiScratchRuntime.visitNotes.delete(id);
  persistState();
  emit();
  return true;
}

export function duplicateScratch(
  id: string,
  placement?: ScratchPlacement,
): ScratchItem | undefined {
  const found = multiScratchRuntime.state.scratches.find((s) => s.id === id);
  if (!found) return undefined;
  const source = scratchWithSavedNote(found);

  const now = Date.now();
  const baseTitle = source.title.replace(/\s+\(Copy(?:\s+\d+)?\)$/, '');
  const existingMatches = multiScratchRuntime.state.scratches.filter(
    (s) => s.title.startsWith(baseTitle) && s.title.includes('(Copy'),
  );
  const copyIndex = existingMatches.length + 1;
  const newTitle = copyIndex === 1 ? `${baseTitle} (Copy)` : `${baseTitle} (Copy ${copyIndex})`;

  const { snippet: _snippet, archived: _archived, archivedAt: _archivedAt, ...rest } = source;
  const copy: ScratchItem = {
    ...rest,
    id: `scratch-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: newTitle,
    pinned: false,
    createdAt: now,
    updatedAt: now,
  };

  const columns = columnsWithNewScratch(copy.id, placement);
  multiScratchRuntime.state = {
    ...multiScratchRuntime.state,
    scratches: [copy, ...multiScratchRuntime.state.scratches],
    columns,
    activeId: columns[0]!,
    splitId: columns.length > 1 ? columns[1]! : null,
  };

  persistState();
  emit();
  return copy;
}

export function pinScratch(id: string, pinned: boolean): void {
  if (id === DEFAULT_NOTE_ID) return;
  updateScratch(id, { pinned });
}

export function archiveScratch(id: string, archived: boolean): boolean {
  if (id === DEFAULT_NOTE_ID) return false;
  const { state } = multiScratchRuntime;
  const current = state.scratches.find((s) => s.id === id);
  if (!current || Boolean(current.archived) === archived) return false;
  if (!archived) {
    updateScratch(id, { archived: undefined, archivedAt: undefined });
    return true;
  }
  const working = state.scratches.filter((s) => s.id !== id && !s.archived);
  if (working.length === 0) return false;

  let nextCols = state.columns.filter((cId) => cId !== id);
  if (nextCols.length === 0) nextCols = [working[0]!.id];
  multiScratchRuntime.state = {
    ...state,
    scratches: state.scratches.map((s) =>
      s.id === id
        ? { ...s, archived: true, archivedAt: new Date().toISOString(), updatedAt: Date.now() }
        : s,
    ),
    columns: nextCols,
    activeId: nextCols[0]!,
    splitId: nextCols.length > 1 ? nextCols[1]! : null,
    columnWidths:
      nextCols.length === state.columns.length
        ? state.columnWidths
        : defaultWidthsForCount(nextCols.length),
  };
  persistState();
  emit();
  return true;
}

export function ensureScratchForProblem(
  problemId: string,
  problemTitle?: string,
  type: ScratchType = 'code',
  lang: ScratchLang = DEFAULT_SCRATCH_LANG,
): ScratchItem {
  const existing = multiScratchRuntime.state.scratches.find(
    (s) => s.problemId === problemId && !s.snippet,
  );
  if (existing) {
    archiveScratch(existing.id, false);
    setActiveScratchId(existing.id);
    return getScratch(existing.id) ?? existing;
  }

  const canonical = getCanonicalInterviewStub(problemId);
  if (canonical && type === 'code' && (lang === 'typescript' || lang === 'python')) {
    const stubOptions = toScratchOptionsFromStub(canonical, lang);
    return createScratch({
      ...stubOptions,
      problemId,
      title: problemTitle ? `${problemTitle} Scratch` : stubOptions.title,
      ...(problemTitle ? { problemTitle } : {}),
    });
  }

  const title = problemTitle
    ? `${problemTitle} Scratch`
    : canonical
      ? `${canonical.title} Scratch`
      : `Problem ${problemId} Scratch`;

  if (type !== 'code') {
    return createScratch({
      title,
      type,
      problemId,
      problemTitle,
      tags: ['problem', problemId, ...(canonical ? [canonical.pattern.toLowerCase()] : [])],
    });
  }

  return createScratch({
    title,
    type: 'code',
    codeLang: lang,
    problemId,
    problemTitle,
    tags: canonical ? [...canonical.tags] : ['problem', problemId],
    content: problemStarterCode(problemTitle ?? problemId, lang),
  });
}

export function findSnippetScratch(key: string): ScratchItem | undefined {
  return multiScratchRuntime.state.scratches.find((s) => s.snippet?.key === key);
}

export function ensureScratchForSnippet(options: EnsureSnippetScratchOptions): ScratchItem {
  const existing = findSnippetScratch(options.snippet.key);
  if (existing) {
    archiveScratch(existing.id, false);
    const lesson = options.lesson ?? existing.lesson;
    const problemId = options.problemId ?? existing.problemId;
    const problemTitle = options.problemTitle ?? existing.problemTitle;
    const bindingChanged =
      JSON.stringify(existing.snippet) !== JSON.stringify(options.snippet) ||
      JSON.stringify(existing.lesson) !== JSON.stringify(lesson) ||
      existing.problemId !== problemId ||
      existing.problemTitle !== problemTitle;
    if (bindingChanged) {
      multiScratchRuntime.state = {
        ...multiScratchRuntime.state,
        scratches: multiScratchRuntime.state.scratches.map((s) =>
          s.id === existing.id
            ? {
                ...s,
                snippet: options.snippet,
                ...(lesson ? { lesson } : {}),
                ...(problemId ? { problemId } : {}),
                ...(problemTitle ? { problemTitle } : {}),
              }
            : s,
        ),
      };
      persistState();
      emit();
    }
    setActiveScratchId(existing.id);
    return getScratch(existing.id) ?? existing;
  }
  return createScratch({
    title: options.title,
    type: 'code',
    codeLang: scratchLangFor(options.snippet.lang) ?? 'typescript',
    content: options.seedDraft,
    snippet: options.snippet,
    lesson: options.lesson,
    problemId: options.problemId,
    problemTitle: options.problemTitle,
    tags: ['snippet', ...(options.lesson ? ['lesson'] : [])],
  });
}

export function useMultiScratches(): readonly ScratchItem[] {
  return useSyncExternalStore(subscribeMultiScratches, getMultiScratches, getMultiScratches);
}

export function useMultiScratchScope(): string {
  return useSyncExternalStore(subscribeMultiScratches, getMultiScratchScope, getMultiScratchScope);
}

export function useScratchScopeReady(): boolean {
  return useSyncExternalStore(
    subscribeMultiScratches,
    () => multiScratchRuntime.scratchScopeReady,
    () => false,
  );
}

export function useVisitScratchNote(id: string): string {
  return useSyncExternalStore(
    subscribeMultiScratches,
    () => getVisitScratchNote(id),
    () => '',
  );
}

export function useGuestScratchNote(): string {
  return useSyncExternalStore(
    subscribeMultiScratches,
    () => {
      const note =
        multiScratchRuntime.scratchScope === GUEST_SCRATCH_SCOPE
          ? getScratch(DEFAULT_NOTE_ID)
          : undefined;
      return note?.noteFormat === 'blocks' ? note.content : '';
    },
    () => '',
  );
}

export function setGuestScratchNote(id: string, content: string): boolean {
  if (!confirmGuestScratchScope()) return false;
  updateScratch(id, { content, noteFormat: 'blocks' });
  return true;
}

export function useActiveScratch(): ScratchItem | undefined {
  return useSyncExternalStore(subscribeMultiScratches, getActiveScratch, getActiveScratch);
}

export function useActiveScratchId(): string {
  return useSyncExternalStore(subscribeMultiScratches, getActiveScratchId, getActiveScratchId);
}

export function useMultiScratchColumnIds(): readonly string[] {
  return useSyncExternalStore(subscribeMultiScratches, getColumnScratchIds, getColumnScratchIds);
}

export function useColumnCount(): 1 | 2 | 3 {
  return useSyncExternalStore(subscribeMultiScratches, getColumnCount, getColumnCount);
}

export function useColumnWidths(): readonly number[] {
  return useSyncExternalStore(subscribeMultiScratches, getColumnWidths, getColumnWidths);
}

export function useStudioFocus(): boolean {
  return useSyncExternalStore(subscribeMultiScratches, getStudioFocus, getStudioFocus);
}
