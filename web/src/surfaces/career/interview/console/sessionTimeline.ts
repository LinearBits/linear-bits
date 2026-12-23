import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

/**
 * Interview Studio beat timeline — durable event log (not media recording).
 * Transport "record" starts/stops capture; key console events auto-stamp beats
 * so the Timeline tab can jump to any moment.
 */
export interface TimelineEvent {
  id: string;
  /** Seconds since recording started. */
  at: number;
  kind: 'session' | 'marker' | 'layout' | 'panel' | 'question' | 'candidate';
  label: string;
  panelId?: string;
  snapshotRef?: string;
}

const MAX_EVENTS = 500;
const MAX_RECENT_CANDIDATE_INTERACTIONS = 256;
/** Beats the trim never drops: the session spine and anything the host marked. */
const PINNED_KINDS = new Set<TimelineEvent['kind']>(['session', 'marker']);
const EMPTY_EVENTS: TimelineEvent[] = [];

function trim(list: TimelineEvent[]): TimelineEvent[] {
  if (list.length <= MAX_EVENTS) return list;
  let over = list.length - MAX_EVENTS;
  const keep: boolean[] = list.map(() => true);
  for (let i = 0; i < list.length && over > 0; i++) {
    if (PINNED_KINDS.has(list[i]!.kind)) continue;
    keep[i] = false;
    over -= 1;
  }
  return list.filter((_, i) => keep[i]);
}

function nextSeqAfter(list: TimelineEvent[]): number {
  let max = -1;
  for (const e of list) {
    const n = /^ev(\d+)$/.exec(e.id ?? '');
    if (n) max = Math.max(max, Number(n[1]));
  }
  return max + 1;
}

export type RecordEventOpts = {
  panelId?: string;
  snapshotRef?: string;
};

export type CandidateInteractionOpts = RecordEventOpts & {
  dedupeKey?: string;
  dedupeMs?: number;
};

export interface SessionTimelineStore {
  subscribe: (l: () => void) => () => void;
  getEvents: () => TimelineEvent[];
  getRecording: () => boolean;
  getCandidateBeatCount: () => number;
  recordEvent: (
    kind: TimelineEvent['kind'],
    label: string,
    opts?: RecordEventOpts,
  ) => TimelineEvent | null;
  recordCandidateInteraction: (
    label: string,
    opts?: CandidateInteractionOpts,
  ) => TimelineEvent | null;
  currentBeatSeconds: () => number;
  startRecording: () => void;
  stopRecording: () => void;
  clearTimeline: (opts?: { keepClock?: boolean }) => void;
  hydrateTimeline: (
    next: TimelineEvent[],
    opts?: { recording?: boolean; sessionId?: string | null },
  ) => void;
  serializeTimeline: () => TimelineEvent[];
}

export const SESSION_TIMELINE_TOKEN =
  createRuntimeToken<SessionTimelineStore>('career/session-timeline');

function createSessionTimelineStore(
  runtime: AppRuntime = currentAppRuntime(),
): SessionTimelineStore {
  let events: TimelineEvent[] = [];
  let recording = false;
  let sessionStartedAt = performance.now();
  let seq = 0;
  let candidateBeats = 0;
  let timelineSessionId: string | null = null;
  const recentCandidateInteractions = new Map<string, number>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const beatSeconds = (now: number) => Math.max(0, Math.floor((now - sessionStartedAt) / 1000));

  const appendEvent = (
    kind: TimelineEvent['kind'],
    label: string,
    at: number,
    opts?: RecordEventOpts,
  ): TimelineEvent => {
    const ev: TimelineEvent = { id: `ev${seq++}`, at, kind, label };
    if (opts?.panelId !== undefined) ev.panelId = opts.panelId;
    if (opts?.snapshotRef !== undefined) ev.snapshotRef = opts.snapshotRef;
    if (kind === 'candidate') candidateBeats += 1;
    events = trim([...events, ev]);
    emit();
    return ev;
  };

  const recordEvent = (
    kind: TimelineEvent['kind'],
    label: string,
    opts?: RecordEventOpts,
  ): TimelineEvent | null => {
    if (!recording) return null;
    return appendEvent(kind, label, beatSeconds(performance.now()), opts);
  };

  const clearTimeline = (opts?: { keepClock?: boolean }): void => {
    events = [];
    candidateBeats = 0;
    if (!opts?.keepClock) {
      recording = false;
      timelineSessionId = null;
      sessionStartedAt = performance.now();
    }
    recentCandidateInteractions.clear();
    emit();
  };

  registerAccountSessionReset(() => clearTimeline());
  onAccountStateCleared(() => clearTimeline());
  runtime.onAccountReset(() => clearTimeline());

  return {
    subscribe: (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    getEvents: () => events,
    getRecording: () => recording,
    getCandidateBeatCount: () => candidateBeats,
    recordEvent,
    recordCandidateInteraction: (label, opts) => {
      const now = performance.now();
      const key = opts?.dedupeKey ?? label;
      const dedupeMs = opts?.dedupeMs ?? 2500;
      if (dedupeMs > 0) {
        if (now - (recentCandidateInteractions.get(key) ?? -Infinity) < dedupeMs) return null;
        recentCandidateInteractions.delete(key);
        recentCandidateInteractions.set(key, now);
        while (recentCandidateInteractions.size > MAX_RECENT_CANDIDATE_INTERACTIONS) {
          recentCandidateInteractions.delete(recentCandidateInteractions.keys().next().value!);
        }
      }
      return appendEvent('candidate', label, beatSeconds(now), opts);
    },
    currentBeatSeconds: () => (recording ? beatSeconds(performance.now()) : 0),
    startRecording: () => {
      if (recording) return;
      recording = true;
      emit();
      recordEvent('session', 'Recording started');
    },
    stopRecording: () => {
      if (!recording) return;
      recordEvent('session', 'Recording stopped');
      recording = false;
      emit();
    },
    clearTimeline,
    hydrateTimeline: (next, opts) => {
      const previousIds = new Set(events.map((e) => e.id));
      const sameSession = opts?.sessionId === undefined || opts.sessionId === timelineSessionId;
      if (opts?.sessionId !== undefined) timelineSessionId = opts.sessionId;
      const incoming = trim(
        Array.isArray(next) ? next.map((e, i) => ({ ...e, id: e.id || `ev${i}` })) : [],
      );
      const continuation = sameSession && incoming.some((e) => previousIds.has(e.id));
      if (continuation) {
        const incomingIds = new Set(incoming.map((e) => e.id));
        const localOnly = events.filter((e) => !incomingIds.has(e.id));
        events = trim([...incoming, ...localOnly].sort((a, b) => a.at - b.at));
      } else {
        events = incoming;
        const lastAt = events.length > 0 ? events[events.length - 1]!.at : 0;
        sessionStartedAt = performance.now() - lastAt * 1000;
        recentCandidateInteractions.clear();
      }
      const fromLog = events.filter((e) => e.kind === 'candidate').length;
      candidateBeats = continuation ? Math.max(candidateBeats, fromLog) : fromLog;
      seq = nextSeqAfter(events);
      recording = !!opts?.recording;
      emit();
    },
    serializeTimeline: () => events,
  };
}

export function getSessionTimeline(runtime: AppRuntime): SessionTimelineStore {
  return runtime.get(SESSION_TIMELINE_TOKEN, createSessionTimelineStore);
}

export function subscribeTimeline(
  l: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  return getSessionTimeline(runtime).subscribe(l);
}

export function getTimelineEvents(runtime: AppRuntime = currentAppRuntime()): TimelineEvent[] {
  return getSessionTimeline(runtime).getEvents();
}

export function getRecording(runtime: AppRuntime = currentAppRuntime()): boolean {
  return getSessionTimeline(runtime).getRecording();
}

export function getCandidateBeatCount(runtime: AppRuntime = currentAppRuntime()): number {
  return getSessionTimeline(runtime).getCandidateBeatCount();
}

export function recordEvent(
  kind: TimelineEvent['kind'],
  label: string,
  opts?: RecordEventOpts,
  runtime: AppRuntime = currentAppRuntime(),
): TimelineEvent | null {
  return getSessionTimeline(runtime).recordEvent(kind, label, opts);
}

export function recordCandidateInteraction(
  label: string,
  opts?: CandidateInteractionOpts,
  runtime: AppRuntime = currentAppRuntime(),
): TimelineEvent | null {
  return getSessionTimeline(runtime).recordCandidateInteraction(label, opts);
}

export function currentBeatSeconds(runtime: AppRuntime = currentAppRuntime()): number {
  return getSessionTimeline(runtime).currentBeatSeconds();
}

export function startRecording(runtime: AppRuntime = currentAppRuntime()): void {
  getSessionTimeline(runtime).startRecording();
}

export function stopRecording(runtime: AppRuntime = currentAppRuntime()): void {
  getSessionTimeline(runtime).stopRecording();
}

export function clearTimeline(
  opts?: { keepClock?: boolean },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  getSessionTimeline(runtime).clearTimeline(opts);
}

export function hydrateTimeline(
  next: TimelineEvent[],
  opts?: { recording?: boolean; sessionId?: string | null },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  getSessionTimeline(runtime).hydrateTimeline(next, opts);
}

export function serializeTimeline(runtime: AppRuntime = currentAppRuntime()): TimelineEvent[] {
  return getSessionTimeline(runtime).serializeTimeline();
}

export function useSessionTimeline(): { events: TimelineEvent[]; recording: boolean } {
  const runtime = useAppRuntime();
  const store = getSessionTimeline(runtime);
  const readEvents = useCallback(() => store.getEvents(), [store]);
  const readRecording = useCallback(() => store.getRecording(), [store]);
  const evs = useSyncExternalStore(store.subscribe, readEvents, () => EMPTY_EVENTS);
  const rec = useSyncExternalStore(store.subscribe, readRecording, () => false);
  return { events: evs, recording: rec };
}

export function useTimelineEventCount(): number {
  const store = getSessionTimeline(useAppRuntime());
  const read = useCallback(() => store.getEvents().length, [store]);
  return useSyncExternalStore(store.subscribe, read, () => 0);
}

export function useTimelineRecording(): boolean {
  const store = getSessionTimeline(useAppRuntime());
  const read = useCallback(() => store.getRecording(), [store]);
  return useSyncExternalStore(store.subscribe, read, () => false);
}

export function useCandidateBeatCount(): number {
  const store = getSessionTimeline(useAppRuntime());
  const read = useCallback(() => store.getCandidateBeatCount(), [store]);
  return useSyncExternalStore(store.subscribe, read, () => 0);
}
