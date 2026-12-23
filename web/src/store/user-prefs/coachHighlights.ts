import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { briefFor, type ProblemBriefPoint } from '@/content/problemBriefs';
import type { Item } from '@/content/types';
import {
  isFormulaLikeBriefText,
  isImportantBriefTerm,
  markKey,
  tokenizeBriefText,
} from '@/lib/problem/briefGuidedTerms';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { createKeyedStore, type KeyedStore } from '@/store/createKeyedStore';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

const MAX_ITEMS = 80;
const MAX_ANSWERS = 24;
const MAX_TERMS = 12;
const MAX_MARKS = 20;
const MAX_ANSWER_CHARS = 8_000;
const COACH_HIGHLIGHTS_EVENT = 'linear-pad:coach-highlights-changed';

interface SavedHighlights {
  contentVersion: string;
  visible: boolean;
  answers: Record<string, string[]>;
}

interface AccountHighlights {
  schemaVersion: 1;
  items: Record<string, SavedHighlights>;
}

const EMPTY_STATE: AccountHighlights = { schemaVersion: 1, items: {} };
const EMPTY_TERMS: readonly string[] = [];

interface CoachHighlightsState {
  readonly snapshots: KeyedStore<AccountHighlights>;
  subscriptions: number;
  onStorage: (event: StorageEvent) => void;
  onLocalChange: (event: Event) => void;
}

const COACH_HIGHLIGHTS_TOKEN = createRuntimeToken<CoachHighlightsState>(
  'store/user-prefs/coachHighlights',
);

function stateOf(runtime: AppRuntime): CoachHighlightsState {
  return runtime.get(COACH_HIGHLIGHTS_TOKEN, (rt) => {
    const state: CoachHighlightsState = {
      snapshots: createKeyedStore<AccountHighlights>({ notify: 'sync', maxEntries: 8 }),
      subscriptions: 0,
      onStorage(event: StorageEvent) {
        if (event.key !== null && !event.key.startsWith(STORAGE_KEYS.AI_COACH_HIGHLIGHTS(''))) {
          return;
        }
        state.snapshots.clear();
      },
      onLocalChange(event: Event) {
        const accountId = (event as CustomEvent<string>).detail;
        if (typeof accountId !== 'string') return;
        state.snapshots.remove(accountId);
      },
    };
    rt.onAccountReset(() => {
      state.snapshots.clear();
    });
    return state;
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validStoredState(value: unknown): value is AccountHighlights {
  if (!isRecord(value) || value.schemaVersion !== 1 || !isRecord(value.items)) return false;
  const items = Object.entries(value.items);
  if (items.length > MAX_ITEMS) return false;
  return items.every(([itemId, entry]) => {
    if (!/^[a-zA-Z0-9:_-]{1,160}$/.test(itemId) || !isRecord(entry)) return false;
    if (
      typeof entry.contentVersion !== 'string' ||
      !entry.contentVersion ||
      entry.contentVersion.length > 160 ||
      typeof entry.visible !== 'boolean' ||
      !isRecord(entry.answers)
    ) {
      return false;
    }
    const answers = Object.entries(entry.answers);
    return (
      answers.length <= MAX_ANSWERS &&
      answers.every(
        ([id, terms]) =>
          /^[a-zA-Z0-9:_-]{1,160}$/.test(id) &&
          Array.isArray(terms) &&
          terms.length <= MAX_TERMS &&
          terms.every((term) => typeof term === 'string' && term.length > 0 && term.length <= 80),
      )
    );
  });
}

function getState(accountId: string, runtime: AppRuntime = currentAppRuntime()): AccountHighlights {
  if (!accountId) return EMPTY_STATE;
  const { snapshots } = stateOf(runtime);
  const cached = snapshots.get(accountId);
  if (cached) return cached;
  const loaded = readStorageJson(
    STORAGE_KEYS.AI_COACH_HIGHLIGHTS(accountId),
    EMPTY_STATE,
    validStoredState,
  );
  snapshots.seed(accountId, loaded);
  return loaded;
}

function saveState(
  accountId: string,
  next: AccountHighlights,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  writeStorageJson(STORAGE_KEYS.AI_COACH_HIGHLIGHTS(accountId), next);
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent<string>(COACH_HIGHLIGHTS_EVENT, { detail: accountId }));
  }
  // After the event, whose listener drops the snapshot: storage may have refused the write.
  stateOf(runtime).snapshots.set(accountId, next);
}

function subscribe(runtime: AppRuntime, accountId: string, listener: () => void): () => void {
  if (!accountId) return () => {};
  const state = stateOf(runtime);
  if (state.subscriptions++ === 0 && typeof window !== 'undefined') {
    window.addEventListener('storage', state.onStorage);
    window.addEventListener(COACH_HIGHLIGHTS_EVENT, state.onLocalChange);
  }
  const unsubscribe = state.snapshots.subscribe(accountId, listener);
  return () => {
    unsubscribe();
    state.subscriptions -= 1;
    if (state.subscriptions === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', state.onStorage);
      window.removeEventListener(COACH_HIGHLIGHTS_EVENT, state.onLocalChange);
    }
  };
}

function normalize(text: string): string {
  const words =
    text
      .toLowerCase()
      .normalize('NFKC')
      .match(/[a-z0-9]+/g) ?? [];
  return words
    .map((word) => {
      if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
      if (word.length > 4 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
      return word;
    })
    .join(' ');
}

function containsTerm(text: string, term: string): boolean {
  return ` ${text} `.includes(` ${term} `);
}

function pointTexts(point: ProblemBriefPoint): string[] {
  if (point.kind !== 'constraints') return [point.text];
  if (point.items?.length) return point.items.map((item) => item.trim()).filter(Boolean);
  return point.text
    .split(/\s*[·|]\s*|\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function highlightable(point: ProblemBriefPoint): boolean {
  return (
    point.kind !== 'recipe' &&
    point.kind !== 'equation' &&
    !point.code &&
    (point.kind === 'constraints' || !isFormulaLikeBriefText(point.text))
  );
}

function candidateTerms(item: Item, answer: string): string[] {
  const answerWords = normalize(answer.slice(0, MAX_ANSWER_CHARS));
  if (!answerWords) return [];
  const found = new Set<string>();
  for (const point of briefFor(item).points) {
    if (!highlightable(point)) continue;
    for (const text of pointTexts(point)) {
      for (const token of tokenizeBriefText(text)) {
        if (
          token.kind === 'gap' ||
          (token.kind !== 'phrase' && !isImportantBriefTerm(token.text))
        ) {
          continue;
        }
        const term = normalize(token.text);
        if (term.length < 3 || term.length > 80 || !containsTerm(answerWords, term)) continue;
        found.add(term);
        if (found.size >= MAX_TERMS) return [...found];
      }
    }
  }
  return [...found];
}

export function registerCoachHighlights({
  accountId,
  item,
  historyId,
  text,
  runtime,
}: {
  accountId: string;
  item: Item;
  historyId: string;
  text: string;
  runtime?: AppRuntime;
}): boolean {
  if (
    !accountId ||
    accountId.length > 160 ||
    item.kind !== 'problem' ||
    !/^[a-zA-Z0-9:_-]{1,160}$/.test(item.id) ||
    !item.contentVersion?.trim() ||
    !/^[a-zA-Z0-9:_-]{1,160}$/.test(historyId) ||
    !text.trim()
  ) {
    return false;
  }
  let terms: string[];
  try {
    terms = candidateTerms(item, text);
  } catch {
    return false;
  }
  if (terms.length === 0) return false;
  const state = getState(accountId, runtime);
  const previous = state.items[item.id];
  const sameVersion = previous?.contentVersion === item.contentVersion;
  const priorTerms = sameVersion && previous ? previous.answers[historyId] : undefined;
  if (
    priorTerms?.length === terms.length &&
    priorTerms.every((term, index) => term === terms[index])
  ) {
    return true;
  }
  const answers = sameVersion && previous ? { ...previous.answers } : {};
  delete answers[historyId];
  answers[historyId] = terms;
  while (Object.keys(answers).length > MAX_ANSWERS) delete answers[Object.keys(answers)[0]!];
  const items = { ...state.items };
  delete items[item.id];
  items[item.id] = {
    contentVersion: item.contentVersion,
    visible: sameVersion && previous ? previous.visible : false,
    answers,
  };
  while (Object.keys(items).length > MAX_ITEMS) delete items[Object.keys(items)[0]!];
  saveState(accountId, { schemaVersion: 1, items }, runtime);
  return true;
}

export function removeCoachHighlightsForAnswer({
  accountId,
  itemId,
  historyId,
  runtime,
}: {
  accountId: string;
  itemId: string;
  historyId: string;
  runtime?: AppRuntime;
}): void {
  if (!accountId || !itemId || !historyId) return;
  const state = getState(accountId, runtime);
  const entry = state.items[itemId];
  if (!entry || !Object.hasOwn(entry.answers, historyId)) return;
  const answers = { ...entry.answers };
  delete answers[historyId];
  const items = { ...state.items };
  if (Object.keys(answers).length > 0) items[itemId] = { ...entry, answers };
  else delete items[itemId];
  saveState(accountId, { schemaVersion: 1, items }, runtime);
}

export function clearCoachHighlightsForAccount(
  accountId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (accountId) saveState(accountId, EMPTY_STATE, runtime);
}

function setVisible(
  accountId: string,
  itemId: string,
  contentVersion: string,
  visible: boolean,
  runtime: AppRuntime,
): void {
  if (!accountId || !itemId || !contentVersion) return;
  const state = getState(accountId, runtime);
  const entry = state.items[itemId];
  if (!entry || entry.contentVersion !== contentVersion || entry.visible === visible) return;
  saveState(
    accountId,
    {
      schemaVersion: 1,
      items: { ...state.items, [itemId]: { ...entry, visible } },
    },
    runtime,
  );
}

export function useCoachHighlights(accountId: string, itemId: string, contentVersion: string) {
  const runtime = useAppRuntime();
  const subscribeAccount = useCallback(
    (listener: () => void) => subscribe(runtime, accountId, listener),
    [accountId, runtime],
  );
  const readAccount = useCallback(() => getState(accountId, runtime), [accountId, runtime]);
  const state = useSyncExternalStore(subscribeAccount, readAccount, () => EMPTY_STATE);
  const entry = state.items[itemId];
  const active = entry?.contentVersion === contentVersion ? entry : undefined;
  const terms = useMemo(() => {
    if (!active) return EMPTY_TERMS;
    return [...new Set(Object.values(active.answers).flat())];
  }, [active]);
  const toggleVisible = useCallback(() => {
    const current = getState(accountId, runtime).items[itemId];
    if (current?.contentVersion === contentVersion) {
      setVisible(accountId, itemId, contentVersion, !current.visible, runtime);
    }
  }, [accountId, contentVersion, itemId, runtime]);
  return {
    hasHighlights: terms.length > 0,
    visible: active?.visible ?? false,
    terms,
    toggleVisible,
  };
}

export function deriveCoachHighlightKeys(
  points: readonly ProblemBriefPoint[],
  terms: readonly string[],
): ReadonlySet<string> {
  const keys = new Set<string>();
  if (terms.length === 0) return keys;
  for (const [pointIndex, point] of points.entries()) {
    if (!highlightable(point)) continue;
    if (point.kind === 'constraints') {
      for (const [chipIndex, text] of pointTexts(point).entries()) {
        if (terms.some((term) => containsTerm(normalize(text), term))) {
          keys.add(markKey(pointIndex, chipIndex));
        }
        if (keys.size >= MAX_MARKS) return keys;
      }
    } else {
      for (const token of tokenizeBriefText(point.text)) {
        if (token.kind === 'gap') continue;
        if (terms.some((term) => containsTerm(normalize(token.text), term))) {
          keys.add(markKey(pointIndex, token.index));
        }
        if (keys.size >= MAX_MARKS) return keys;
      }
    }
    if (keys.size >= MAX_MARKS) return keys;
  }
  return keys;
}

export interface CoachHighlightItemSummary {
  itemId: string;
  contentVersion: string;
  answerCount: number;
  terms: readonly string[];
}

const EMPTY_ITEM_SUMMARIES: readonly CoachHighlightItemSummary[] = [];

export function useAccountCoachHighlightItems(
  accountId: string | null | undefined,
): readonly CoachHighlightItemSummary[] {
  const runtime = useAppRuntime();
  const safeId = accountId ?? '';
  const subscribeAccount = useCallback(
    (listener: () => void) => subscribe(runtime, safeId, listener),
    [runtime, safeId],
  );
  const readAccount = useCallback(() => getState(safeId, runtime), [runtime, safeId]);
  const state = useSyncExternalStore(subscribeAccount, readAccount, () => EMPTY_STATE);
  return useMemo(() => {
    const entries = Object.entries(state.items);
    if (entries.length === 0) return EMPTY_ITEM_SUMMARIES;
    return entries
      .map(([itemId, entry]) => ({
        itemId,
        contentVersion: entry.contentVersion,
        answerCount: Object.keys(entry.answers).length,
        terms: [...new Set(Object.values(entry.answers).flat())],
      }))
      .reverse();
  }, [state.items]);
}

export function resetCoachHighlightsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  stateOf(runtime).snapshots.clear();
}
