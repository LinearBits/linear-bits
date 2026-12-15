import { useSyncExternalStore } from 'react';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';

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

/**
 * Beats kept in the log. A 60-minute interview with an active candidate emits
 * well over a thousand: the scrubber becomes a solid bar of overlapping dots,
 * the list a re-rendered thousand-node subtree, and the session PATCH body grows
 * monotonically for the whole session — all in the back half of exactly the
 * interview these panels exist to support.
 */
const MAX_EVENTS = 500;
const MAX_RECENT_CANDIDATE_INTERACTIONS = 256;
/** Beats the trim never drops: the session spine and anything the host marked. */
const PINNED_KINDS = new Set<TimelineEvent['kind']>(['session', 'marker']);

let events: TimelineEvent[] = [];
let recording = false;
let sessionStartedAt = performance.now();
let seq = 0;
/** Survives trimming, so "N interactions" does not silently under-report. */
let candidateBeats = 0;
/** Session the log belongs to, when the hydrating caller named one. */
let timelineSessionId: string | null = null;
const recentCandidateInteractions = new Map<string, number>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/**
 * Drop oldest evictable beats until the log fits. Pinned kinds are kept even
 * past the cap — a marker the host placed is the whole point of the scrubber,
 * and the session spine is what the recap reads.
 */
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

/**
 * Ids must stay unique across a trim. Before the cap, `ev0..evN-1` was dense, so
 * a hydrate could set `seq = events.length`; once the front is evicted a
 * persisted array can be 500 rows numbered ev900..ev1399 and that would restart
 * the counter at 500 and collide — duplicate React keys, and `find(e.id ===
 * activeId)` resolving to the wrong beat (wrong audio seek, wrong snapshot).
 */
function nextSeqAfter(list: TimelineEvent[]): number {
  let max = -1;
  for (const e of list) {
    const n = /^ev(\d+)$/.exec(e.id ?? '');
    if (n) max = Math.max(max, Number(n[1]));
  }
  return max + 1;
}

export function subscribeTimeline(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function getTimelineEvents(): TimelineEvent[] {
  return events;
}
export function getRecording(): boolean {
  return recording;
}

/**
 * One clock for every row on the timeline.
 *
 * Host beats used to measure from a separate recording-start anchor and
 * candidate rows from `sessionStartedAt`. Those anchors agreed while recording
 * but diverged across a hydrate, which interleaved replay rows in the wrong
 * order. `sessionStartedAt` is the anchor that is always meaningful, so both
 * kinds use it.
 */
function beatSeconds(now: number): number {
  return Math.max(0, Math.floor((now - sessionStartedAt) / 1000));
}

export type RecordEventOpts = {
  panelId?: string;
  snapshotRef?: string;
};

/** Append one row at the given beat. The only place events enter the log. */
function appendEvent(
  kind: TimelineEvent['kind'],
  label: string,
  at: number,
  opts?: RecordEventOpts,
): TimelineEvent {
  const ev: TimelineEvent = { id: `ev${seq++}`, at, kind, label };
  if (opts?.panelId !== undefined) ev.panelId = opts.panelId;
  if (opts?.snapshotRef !== undefined) ev.snapshotRef = opts.snapshotRef;
  if (kind === 'candidate') candidateBeats += 1;
  events = trim([...events, ev]);
  emit();
  return ev;
}

/** Candidate beats recorded this session, including any the cap has since dropped. */
export function getCandidateBeatCount(): number {
  return candidateBeats;
}

/**
 * Host beats: only captured while the transport is recording.
 */
export function recordEvent(
  kind: TimelineEvent['kind'],
  label: string,
  opts?: RecordEventOpts,
): TimelineEvent | null {
  if (!recording) return null;
  return appendEvent(kind, label, beatSeconds(performance.now()), opts);
}

export type CandidateInteractionOpts = RecordEventOpts & {
  dedupeKey?: string;
  dedupeMs?: number;
};

/**
 * Candidate activity is an automatic, privacy-safe trail: it records only a
 * coarse action label and panel id, never keystrokes, code, answers, or strokes.
 * Repeated editor/board updates are coalesced so the timeline stays readable.
 *
 * Unlike host beats this is captured whether or not the transport is recording —
 * the host needs the activity trail to follow along live.
 */
export function recordCandidateInteraction(
  label: string,
  opts?: CandidateInteractionOpts,
): TimelineEvent | null {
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
}

/** Seconds since recording started (0 when not recording) — used to timestamp note entries. */
export function currentBeatSeconds(): number {
  if (!recording) return 0;
  return beatSeconds(performance.now());
}

export function startRecording(): void {
  if (recording) return;
  recording = true;
  emit();
  recordEvent('session', 'Recording started');
}

export function stopRecording(): void {
  if (!recording) return;
  recordEvent('session', 'Recording stopped');
  recording = false;
  emit();
}

/**
 * Empty the log. `keepClock` is the host clearing beats mid-session: the clock
 * keeps running so new beats still line up with timestamped notes and with an
 * audio take's `beatOffsetSec`. Without it the log starts over as a new session.
 */
export function clearTimeline(opts?: { keepClock?: boolean }): void {
  events = [];
  candidateBeats = 0;
  if (!opts?.keepClock) {
    recording = false;
    timelineSessionId = null;
    sessionStartedAt = performance.now();
  }
  recentCandidateInteractions.clear();
  emit();
}

registerAccountSessionReset(() => clearTimeline());
onAccountStateCleared(() => clearTimeline());

/** Hydrate from durable REST timeline (host load / resume). */
export function hydrateTimeline(
  next: TimelineEvent[],
  opts?: { recording?: boolean; sessionId?: string | null },
): void {
  const previousIds = new Set(events.map((e) => e.id));
  // Beat ids restart at ev0 for every session, so overlapping ids alone cannot
  // tell a re-read from the next interview: a named session that differs from
  // the one the log holds always starts clean.
  const sameSession = opts?.sessionId === undefined || opts.sessionId === timelineSessionId;
  if (opts?.sessionId !== undefined) timelineSessionId = opts.sessionId;
  // Trim on the way in too: a session persisted before the cap existed (or by an
  // older client) would otherwise reload straight past it.
  const incoming = trim(
    Array.isArray(next) ? next.map((e, i) => ({ ...e, id: e.id || `ev${i}` })) : [],
  );
  // A hydrate is either a fresh session or a re-read of the one we are already
  // in — `refresh()` re-hydrates mid-interview. The server copy of a
  // continuation lags the local log by whatever has not been flushed yet, so
  // replacing wholesale dropped those beats, and re-anchoring the clock to the
  // server's last stamp rewound every beat recorded afterwards. Merge by id
  // and leave the anchor alone; only a different session starts clean.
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
  // Recounting unconditionally would reset the trail to whatever survived the
  // cap, so keep the running total across a continuation.
  candidateBeats = continuation ? Math.max(candidateBeats, fromLog) : fromLog;
  seq = nextSeqAfter(events);
  recording = !!opts?.recording;
  emit();
}

export function serializeTimeline(): TimelineEvent[] {
  return events;
}

export function useSessionTimeline(): { events: TimelineEvent[]; recording: boolean } {
  const evs = useSyncExternalStore(subscribeTimeline, getTimelineEvents, getTimelineEvents);
  const rec = useSyncExternalStore(subscribeTimeline, getRecording, getRecording);
  return { events: evs, recording: rec };
}

const getTimelineEventCount = () => events.length;

/** Row count alone: tab headers need only the number, which stops changing once the log hits its cap. */
export function useTimelineEventCount(): number {
  return useSyncExternalStore(subscribeTimeline, getTimelineEventCount, getTimelineEventCount);
}

/**
 * Recording flag alone. Every beat replaces `events`, so a subscriber that only
 * needs the flag (the always-mounted transport cluster) must not take the array.
 */
export function useTimelineRecording(): boolean {
  return useSyncExternalStore(subscribeTimeline, getRecording, getRecording);
}

/** Candidate beats including any the cap dropped, without taking the events array. */
export function useCandidateBeatCount(): number {
  return useSyncExternalStore(subscribeTimeline, getCandidateBeatCount, getCandidateBeatCount);
}
