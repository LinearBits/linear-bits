import { useCallback, useSyncExternalStore } from 'react';
import { createKeyedStore } from '@/store/createKeyedStore';
import { getPrefs, patchPrefs } from '@/store/persistence/typeAlongPrefs';
import { clearEchoSelection, disposeEchoSelection } from '@/store/patterns/echoSession';
import { applyKey, createState, lineIndexAt } from '@linearbits/typealong/typeAlongEngine';
import { resetStats } from '@/store/typealong/typeAlongStats';
import {
  resetPractice,
  savePracticeChange,
  withLinesTyped,
} from '@/store/typealong/typeAlongPractice';
import {
  flushTypeAlongProgress,
  recordTypeAlongProgress,
  registerTypeAlongRequired,
} from '@/store/persistence/typeAlongProgress';
import {
  INTERVAL_WINDOW,
  NO_OP_OUTCOME,
  coveragePct,
  crossesLine,
  fitRange,
  foldUnit,
  freshRun,
  initFlow,
  inputsChanged,
  linesTracked,
  now,
  practiceFor,
  referenceLines,
  runsToEnd,
  sessionCurriculumId,
  sessionProgressFraction,
  summarizeFromAcc,
  typeAlongStatsKey,
  typeableLineNear,
  type KeyOutcome,
  type TaFlowMode,
  type TaRange,
  type TaSession,
  type TaSessionInputs,
} from './typeAlongSessionModel';

export {
  consistencyPct,
  linesTracked,
  now,
  typeAlongStatsKey,
  wpmOf,
  type KeyOutcome,
  type TaFlowMode,
  type TaRange,
  type TaSession,
  type TaSessionInputs,
} from './typeAlongSessionModel';

/**
 * Subscriptions are per-session and notification is deferred to a microtask;
 * see {@link createKeyedStore} for why both matter here.
 */
const sessions = createKeyedStore<TaSession>();

/** Read a session snapshot without subscribing (safe outside React). */
export function getSession(id: string): TaSession | null {
  return sessions.get(id);
}

/**
 * Create the session if absent, else refresh its content. The mounting owner
 * calls this; sibling nodes only read. Idempotent — supplying unchanged inputs
 * neither replaces the snapshot nor notifies.
 */
export function ensureSession(id: string, inputs: TaSessionInputs, flowMode?: TaFlowMode): void {
  const existing = sessions.get(id);
  if (existing) {
    syncContent(id, inputs);
    return;
  }
  const mode = flowMode ?? getPrefs(inputs.savePersonalization !== false).flow;
  const lines = referenceLines(inputs.reference, inputs.lang);
  sessions.set(id, {
    id,
    inputs,
    flowMode: mode,
    ...initFlow(inputs.reference, mode, inputs.lang),
    runAcc: freshRun(),
    scored: false,
    summary: null,
    endedAt: null,
    peek: false,
    statsVersion: 0,
    range: null,
    pick: null,
    ...lines,
    practice: practiceFor(inputs, lines),
    practiceOpen: false,
  });
}

function syncContent(id: string, inputs: TaSessionInputs): void {
  const s = sessions.get(id);
  if (!s || !inputsChanged(s.inputs, inputs)) return;
  if (inputs.reference !== s.inputs.reference || inputs.lang !== s.inputs.lang) {
    const lines = referenceLines(inputs.reference, inputs.lang);
    sessions.set(id, {
      ...s,
      inputs,
      ...initFlow(inputs.reference, s.flowMode, inputs.lang),
      runAcc: freshRun(),
      scored: false,
      summary: null,
      endedAt: null,
      range: null,
      pick: null,
      ...lines,
      practice: practiceFor(inputs, lines),
    });
    clearEchoSelection(id);
  } else {
    sessions.set(id, { ...s, inputs, practice: practiceFor(inputs, s) });
  }
}

/** Drop a session (call on unmount of its owner). */
export function disposeSession(id: string): void {
  if (sessions.get(id)) flushTypeAlongProgress();
  sessions.remove(id);
  disposeEchoSelection(id);
}

/**
 * Apply one normalized key to a session's typing state. Returns which feel cues
 * the caller should fire, or `null` if the session is unknown.
 */
export function dispatchKey(id: string, key: string): KeyOutcome | null {
  const s = sessions.get(id);
  if (!s) return null;
  const prev = s.state;
  if (prev.done) return NO_OP_OUTCOME;

  const next = applyKey(prev, key);
  if (next === prev) return NO_OP_OUTCOME;

  const mistake = next.mistakes > prev.mistakes;
  const lineChanged = !next.done && crossesLine(prev.source, prev.cursor, next.cursor);
  const comboMilestone =
    !mistake && next.combo > 0 && next.combo % 10 === 0 && next.combo !== prev.combo
      ? next.combo
      : null;

  let runAcc = s.runAcc;
  if (next.strokes > prev.strokes) {
    const t = now();
    const intervals =
      runAcc.lastStrokeAt != null
        ? [...runAcc.intervals, t - runAcc.lastStrokeAt].slice(-INTERVAL_WINDOW)
        : runAcc.intervals;
    runAcc = {
      ...runAcc,
      startedAt: runAcc.startedAt ?? t,
      lastStrokeAt: t,
      intervals,
      coverageAtStart: runAcc.startedAt == null ? coveragePct(s) : runAcc.coverageAtStart,
    };
  }

  let practice = s.practice;
  const finishedUnit = next.done && !prev.done;
  if (practice && (lineChanged || finishedUnit)) {
    const at = Date.now();
    if (linesTracked(s)) {
      const line = lineIndexAt(prev.source, prev.cursor);
      const resume = !runsToEnd(s)
        ? practice.resumeLine
        : next.done
          ? null
          : lineIndexAt(next.source, next.cursor);
      practice = withLinesTyped(practice, s.lineTypeable[line] ? [line] : [], resume, at);
    } else if (finishedUnit && s.unitIndex === s.units.length - 1) {
      const all = s.lineTypeable.flatMap((typeable, line) => (typeable ? [line] : []));
      practice = withLinesTyped(practice, all, null, at);
    }
  }

  let session: TaSession = { ...s, state: next, runAcc, practice };
  let justCompleted = false;
  let unitAdvanced = false;
  if (next.done && !prev.done) {
    const folded = foldUnit(runAcc, next);
    if (s.unitIndex < s.units.length - 1) {
      const unitIndex = s.unitIndex + 1;
      const target = s.units[unitIndex] ?? '';
      session = {
        ...s,
        unitIndex,
        target,
        state: createState(target, s.inputs.lang),
        runAcc: { ...folded, lastStrokeAt: null },
        practice,
      };
      unitAdvanced = true;
      clearEchoSelection(id);
    } else {
      session = summarizeFromAcc({ ...s, state: next, runAcc: folded, practice }, folded);
      justCompleted = true;
    }
  }

  if (session.practice && s.practice && session.practice !== s.practice) {
    const nextPractice = savePracticeChange(
      session.inputs.itemId,
      typeAlongStatsKey(session.inputs),
      session.sourceKey,
      s.practice,
      session.practice,
    );
    session = { ...session, practice: nextPractice };
  }
  sessions.set(id, session);
  const curriculumId = sessionCurriculumId(session.inputs);
  if (session.inputs.savePersonalization !== false) {
    const fromTop = !session.range || session.range.from === session.lineTypeable.indexOf(true);
    if (fromTop) {
      registerTypeAlongRequired(curriculumId);
      recordTypeAlongProgress(
        curriculumId,
        justCompleted && !session.range ? 1 : sessionProgressFraction(session),
      );
    }
    if (unitAdvanced || justCompleted) flushTypeAlongProgress();
  }
  return { changed: true, mistake, lineChanged, comboMilestone, justCompleted, unitAdvanced };
}

/** Restart typing. Mid-run keeps the timer and counts a reset; after a scored finish, starts a fresh pass. */
export function restartSession(id: string): void {
  const s = sessions.get(id);
  if (!s) return;
  const runAcc = s.scored
    ? freshRun()
    : {
        ...freshRun(),
        startedAt: s.runAcc.startedAt,
        resets: s.runAcc.resets + 1,
        coverageAtStart: s.runAcc.coverageAtStart,
      };
  sessions.set(id, {
    ...s,
    ...initFlow(s.inputs.reference, s.flowMode, s.inputs.lang, s.range),
    runAcc,
    scored: false,
    summary: null,
    endedAt: null,
    pick: null,
  });
  clearEchoSelection(id);
}

/** Start a fresh run over `range`, or a whole pass from the top when `range` is null. */
export function startSessionAt(id: string, range: TaRange | null): void {
  const s = sessions.get(id);
  if (!s) return;
  const fitted = fitRange(range, s.lineTypeable);
  sessions.set(id, {
    ...s,
    range: fitted,
    pick: null,
    ...initFlow(s.inputs.reference, s.flowMode, s.inputs.lang, fitted),
    runAcc: freshRun(),
    scored: false,
    summary: null,
    endedAt: null,
  });
  clearEchoSelection(id);
}

/** Start from `line` through the end of the solution. */
export function startSessionAtLine(id: string, line: number): void {
  const s = sessions.get(id);
  if (!s) return;
  startSessionAt(id, { from: line, to: s.lineTypeable.length - 1 });
}

function caretLine(s: TaSession): number {
  if (linesTracked(s)) return lineIndexAt(s.state.source, s.state.cursor);
  return s.range?.from ?? s.lineTypeable.indexOf(true);
}

export function beginPick(id: string, line?: number): void {
  const s = sessions.get(id);
  if (!s) return;
  const at = typeableLineNear(s.lineTypeable, line ?? caretLine(s));
  sessions.set(id, { ...s, pick: { anchor: at, head: at } });
}

export function movePick(id: string, line: number, extend: boolean): void {
  const s = sessions.get(id);
  if (!s?.pick) return;
  const head = Math.min(Math.max(0, line), s.lineTypeable.length - 1);
  const anchor = extend ? s.pick.anchor : head;
  if (s.pick.head === head && s.pick.anchor === anchor) return;
  sessions.set(id, { ...s, pick: { anchor, head } });
}

export function cancelPick(id: string): void {
  const s = sessions.get(id);
  if (!s?.pick) return;
  sessions.set(id, { ...s, pick: null });
}

export function commitPick(id: string): void {
  const s = sessions.get(id);
  if (!s?.pick) return;
  const { anchor, head } = s.pick;
  if (anchor === head) startSessionAtLine(id, head);
  else startSessionAt(id, { from: Math.min(anchor, head), to: Math.max(anchor, head) });
}

export function setPracticeOpen(id: string, open: boolean): void {
  const s = sessions.get(id);
  if (!s || s.practiceOpen === open) return;
  sessions.set(id, { ...s, practiceOpen: open });
}

export function resetPracticeForSession(id: string): void {
  const s = sessions.get(id);
  if (!s?.practice) return;
  resetPractice(s.inputs.itemId, typeAlongStatsKey(s.inputs));
  sessions.set(id, { ...s, practice: practiceFor(s.inputs, s) });
}

export function resetStatsForSession(id: string): void {
  const s = sessions.get(id);
  if (!s) return;
  if (s.inputs.savePersonalization !== false)
    resetStats(s.inputs.itemId, typeAlongStatsKey(s.inputs));
  const summary = s.summary
    ? { ...s.summary, records: { wpm: false, accuracy: false, time: false }, history: [] }
    : s.summary;
  sessions.set(id, { ...s, statsVersion: s.statsVersion + 1, summary });
}

export function setPeek(id: string, peek: boolean): void {
  const s = sessions.get(id);
  if (!s || s.peek === peek) return;
  sessions.set(id, { ...s, peek });
}

export function setFlowMode(id: string, flowMode: TaFlowMode): void {
  const s = sessions.get(id);
  if (!s || s.flowMode === flowMode) return;
  patchPrefs({ flow: flowMode }, s.inputs.savePersonalization !== false);
  sessions.set(id, {
    ...s,
    flowMode,
    ...initFlow(s.inputs.reference, flowMode, s.inputs.lang),
    runAcc: freshRun(),
    scored: false,
    summary: null,
    endedAt: null,
    range: null,
    pick: null,
  });
  clearEchoSelection(id);
}

export function useTypeAlongSession(id: string): TaSession | null {
  const subscribe = useCallback((listener: () => void) => sessions.subscribe(id, listener), [id]);
  return useSyncExternalStore(
    subscribe,
    () => sessions.get(id),
    () => sessions.get(id),
  );
}

export function useTypeAlongSessionSelector<S extends string | number | boolean | null | undefined>(
  id: string,
  select: (session: TaSession | null) => S,
): S {
  const subscribe = useCallback((listener: () => void) => sessions.subscribe(id, listener), [id]);
  const read = () => select(sessions.get(id));
  return useSyncExternalStore(subscribe, read, read);
}

export { getPrefs, patchPrefs, useTypeAlongPrefs } from '@/store/persistence/typeAlongPrefs';
