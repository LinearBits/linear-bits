import { useCallback, useMemo, useState } from 'react';
import { formatRunnableInput, parseRunnableInput } from '@/lib/run';
import { runnerCaseOutputMatches } from '@/lib/run/runnerOutputMatch';
import type { RunnerJsonValue } from '@linear-anim/runtime/core/types';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { CUSTOM_CASE_ID } from './runStudioShared';

export const MAX_SAVED_CASES = 12;
const MAX_NAME_LENGTH = 40;
const MAX_TEXT_LENGTH = 50_000;
const ROW_PREFIX = 'saved:';

/** A testcase the learner wrote and kept. Run like any custom input; never graded. */
export interface RunSavedCase {
  id: string;
  name: string;
  input: string;
  /** What the learner expects back. Blank means "just run it". */
  expected: string;
}

interface SavedCasesState {
  cases: RunSavedCase[];
  /** The Custom input, set aside exactly while a saved case borrows its buffer. */
  scratch: string | null;
}

const EMPTY: SavedCasesState = { cases: [], scratch: null };

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_TEXT_LENGTH;

export function normalizeSavedCases(value: unknown): SavedCasesState {
  if (typeof value !== 'object' || value === null) return EMPTY;
  const raw = value as { cases?: unknown; scratch?: unknown };
  const seen = new Set<string>();
  const cases: RunSavedCase[] = [];
  for (const entry of Array.isArray(raw.cases) ? raw.cases : []) {
    if (cases.length >= MAX_SAVED_CASES) break;
    if (typeof entry !== 'object' || entry === null) continue;
    const item = entry as Partial<Record<keyof RunSavedCase, unknown>>;
    if (!isText(item.id) || !item.id || seen.has(item.id) || !isText(item.input)) continue;
    seen.add(item.id);
    cases.push({
      id: item.id,
      name: isText(item.name) ? item.name.slice(0, MAX_NAME_LENGTH) : '',
      input: item.input,
      expected: isText(item.expected) ? item.expected : '',
    });
  }
  return { cases, scratch: isText(raw.scratch) ? raw.scratch : null };
}

export function savedCaseRowId(id: string): string {
  return `${ROW_PREFIX}${id}`;
}

/** Null when there is nothing to compare: no expectation, or no clean output yet. */
export function savedCaseMatches(expected: string, output: string | null): boolean | null {
  const wanted = expected.trim();
  if (!wanted || output === null) return null;
  let value: RunnerJsonValue = wanted;
  try {
    value = JSON.parse(wanted) as RunnerJsonValue;
  } catch {
    // Not JSON: compare it as the plain text it is.
  }
  return runnerCaseOutputMatches(output, {
    id: 'saved',
    inputId: 'saved',
    comparator: { kind: 'exact', expected: value },
  });
}

function nextName(cases: readonly RunSavedCase[]): string {
  const taken = new Set(cases.map((item) => item.name));
  let index = 1;
  while (taken.has(`My case ${index}`)) index += 1;
  return `My case ${index}`;
}

export function useRunSavedCases({
  itemId,
  ownerKey,
  canSave,
  caseId,
  inputText,
  customText,
  selectCase,
  onCustomChange,
  onLabPick,
}: {
  itemId: string;
  /** Changes with the signed-in account, so one learner's cases never outlive their session. */
  ownerKey: string;
  canSave: boolean;
  caseId: string;
  /** Input of whichever case is selected; a new case starts as a copy of it. */
  inputText: string;
  /** The Custom buffer itself, selected or not. */
  customText: string;
  selectCase: (id: string) => void;
  onCustomChange: (value: string) => void;
  onLabPick: (value: unknown) => void;
}) {
  const scope = `${ownerKey}\n${itemId}`;
  const load = () =>
    normalizeSavedCases(readStorageJson<unknown>(STORAGE_KEYS.RUN_CASES(itemId), null));
  const [loadedScope, setLoadedScope] = useState(scope);
  const [state, setState] = useState<SavedCasesState>(load);
  const [activeState, setActive] = useState<string | null>(null);
  if (loadedScope !== scope) {
    setLoadedScope(scope);
    setState(load());
    setActive(null);
  }

  const active =
    caseId === CUSTOM_CASE_ID
      ? (state.cases.find((item) => item.id === activeState) ?? null)
      : null;
  const activeId = active?.id ?? null;

  const commit = useCallback(
    (next: SavedCasesState) => {
      setState(next);
      if (canSave) writeStorageJson(STORAGE_KEYS.RUN_CASES(itemId), next);
    },
    [canSave, itemId],
  );

  const loadInput = useCallback(
    (text: string) => {
      const parsed = parseRunnableInput(text);
      // Keeps a finished suite on screen; only text that will not parse has to
      // go through the edit path, which retires it.
      if (parsed.ok) {
        onLabPick(parsed.value);
        return;
      }
      selectCase(CUSTOM_CASE_ID);
      onCustomChange(text);
    },
    [onCustomChange, onLabPick, selectCase],
  );

  const select = useCallback(
    (rowId: string) => {
      const saved = rowId.startsWith(ROW_PREFIX)
        ? state.cases.find((item) => savedCaseRowId(item.id) === rowId)
        : undefined;
      if (saved) {
        if (state.scratch === null) commit({ ...state, scratch: customText });
        setActive(saved.id);
        loadInput(saved.input);
        return;
      }
      setActive(null);
      if (rowId === CUSTOM_CASE_ID && state.scratch !== null) {
        const scratch = state.scratch;
        commit({ ...state, scratch: null });
        loadInput(scratch);
        return;
      }
      selectCase(rowId);
    },
    [commit, customText, loadInput, selectCase, state],
  );

  const add = useCallback(() => {
    if (state.cases.length >= MAX_SAVED_CASES) return;
    const created: RunSavedCase = {
      id: crypto.randomUUID(),
      name: nextName(state.cases),
      input: inputText,
      expected: '',
    };
    commit({
      cases: [...state.cases, created],
      scratch: state.scratch ?? customText,
    });
    setActive(created.id);
    loadInput(inputText);
  }, [commit, customText, inputText, loadInput, state]);

  const update = useCallback(
    (id: string, patch: Partial<Omit<RunSavedCase, 'id'>>) => {
      commit({
        ...state,
        cases: state.cases.map((item) =>
          item.id === id
            ? {
                ...item,
                ...patch,
                ...(patch.name !== undefined ? { name: patch.name.slice(0, MAX_NAME_LENGTH) } : {}),
              }
            : item,
        ),
      });
    },
    [commit, state],
  );

  const remove = useCallback(
    (id: string) => {
      const cases = state.cases.filter((item) => item.id !== id);
      if (activeId !== id) {
        commit({ ...state, cases });
        return;
      }
      commit({ cases, scratch: null });
      setActive(null);
      loadInput(state.scratch ?? '');
    },
    [activeId, commit, loadInput, state],
  );

  const changeInput = useCallback(
    (text: string) => {
      onCustomChange(text);
      if (activeId !== null) update(activeId, { input: text });
    },
    [activeId, onCustomChange, update],
  );

  const pickLab = useCallback(
    (value: unknown) => {
      onLabPick(value);
      if (activeId !== null) update(activeId, { input: formatRunnableInput(value) });
    },
    [activeId, onLabPick, update],
  );

  return useMemo(
    () => ({
      cases: state.cases,
      active,
      full: state.cases.length >= MAX_SAVED_CASES,
      select,
      add,
      update,
      remove,
      changeInput,
      pickLab,
    }),
    [active, add, changeInput, pickLab, remove, select, state.cases, update],
  );
}

export type RunSavedCasesApi = ReturnType<typeof useRunSavedCases>;
