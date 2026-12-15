import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  clearTimeline,
  currentBeatSeconds,
  getCandidateBeatCount,
  getRecording,
  getTimelineEvents,
  hydrateTimeline,
  recordCandidateInteraction,
  recordEvent,
  serializeTimeline,
  startRecording,
  stopRecording,
  type TimelineEvent,
} from './sessionTimeline';

describe('sessionTimeline', () => {
  beforeEach(() => {
    stopRecording();
    clearTimeline();
  });

  it('ignores events when not recording', () => {
    expect(recordEvent('marker', 'x')).toBeNull();
    expect(getTimelineEvents()).toHaveLength(0);
  });

  it('auto-records privacy-safe candidate interactions without media recording', () => {
    expect(
      recordCandidateInteraction('Ada edited code', {
        panelId: 'code-1',
        dedupeKey: 'ada:code:code-1',
      }),
    ).toMatchObject({ kind: 'candidate', label: 'Ada edited code', panelId: 'code-1' });
    expect(getRecording()).toBe(false);
    expect(
      recordCandidateInteraction('Ada edited code', {
        panelId: 'code-1',
        dedupeKey: 'ada:code:code-1',
      }),
    ).toBeNull();
    expect(getTimelineEvents()).toHaveLength(1);
  });

  it('records → serializes → hydrates → jump payload preserved', () => {
    startRecording();
    expect(getRecording()).toBe(true);
    const ev = recordEvent('question', 'Two sum', {
      panelId: 'wb1',
      snapshotRef: 'snap-1',
    });
    expect(ev?.panelId).toBe('wb1');
    expect(ev?.snapshotRef).toBe('snap-1');
    stopRecording();
    expect(getRecording()).toBe(false);

    const serialized = serializeTimeline();
    expect(serialized.length).toBeGreaterThanOrEqual(2);

    clearTimeline();
    expect(getTimelineEvents()).toHaveLength(0);

    hydrateTimeline(serialized);
    const restored = getTimelineEvents();
    expect(restored).toHaveLength(serialized.length);
    const q = restored.find((e) => e.kind === 'question');
    expect(q?.label).toBe('Two sum');
    expect(q?.panelId).toBe('wb1');
  });

  it('caps the log, keeps markers, and still counts every candidate beat', () => {
    startRecording();
    recordEvent('marker', 'Kept marker');
    for (let i = 0; i < 700; i++) {
      recordCandidateInteraction(`beat ${i}`, { dedupeKey: `k${i}` });
    }

    const kept = getTimelineEvents();
    expect(kept.length).toBeLessThanOrEqual(500);
    expect(kept.some((e) => e.label === 'Kept marker')).toBe(true);
    // The trail is longer than the log — the counter must not follow the cap.
    expect(getCandidateBeatCount()).toBe(700);
    // Ids stay unique so React keys and id lookups keep resolving.
    expect(new Set(kept.map((e) => e.id)).size).toBe(kept.length);
  });

  it('keeps recent interaction dedupe without retaining every old key', () => {
    for (let index = 0; index < 257; index += 1) {
      recordCandidateInteraction(`beat ${index}`, {
        dedupeKey: `key-${index}`,
        dedupeMs: 60_000,
      });
    }

    expect(
      recordCandidateInteraction('repeat newest', { dedupeKey: 'key-256', dedupeMs: 60_000 }),
    ).toBeNull();
    expect(
      recordCandidateInteraction('repeat oldest', { dedupeKey: 'key-0', dedupeMs: 60_000 }),
    ).not.toBeNull();
    expect(getCandidateBeatCount()).toBe(258);
  });

  it('keeps the candidate total across a mid-session re-read, and resets across sessions', () => {
    startRecording();
    for (let i = 0; i < 4; i++) recordCandidateInteraction(`beat ${i}`, { dedupeKey: `k${i}` });
    expect(getCandidateBeatCount()).toBe(4);

    // `refresh()` re-hydrates the same session — the running total must survive
    // even though the server copy carries fewer rows than we have counted.
    hydrateTimeline(getTimelineEvents().slice(-2), { recording: true });
    expect(getCandidateBeatCount()).toBe(4);

    // A different session shares no ids: start clean.
    hydrateTimeline([{ id: 'other-1', at: 0, kind: 'candidate', label: 'theirs' }]);
    expect(getCandidateBeatCount()).toBe(1);
  });

  it('keeps the beat clock running when the host clears the log mid-session', () => {
    const nowSpy = vi.spyOn(performance, 'now');
    let clock = 1000;
    nowSpy.mockImplementation(() => clock);
    clearTimeline();
    startRecording();
    clock = 1000 + 20 * 60_000;
    clearTimeline({ keepClock: true });
    expect(getTimelineEvents()).toHaveLength(0);
    // Notes stamped 20:00 and the audio take's offset still line up.
    expect(recordEvent('marker', 'after clear')?.at).toBe(20 * 60);
    clearTimeline();
    expect(currentBeatSeconds()).toBe(0);
    nowSpy.mockRestore();
  });

  it('keeps unflushed local beats and the beat clock across a continuation read', () => {
    const nowSpy = vi.spyOn(performance, 'now');
    let clock = 1000;
    nowSpy.mockImplementation(() => clock);
    clearTimeline();
    startRecording();
    clock = 3000;
    recordEvent('marker', 'flushed');
    const serverCopy = serializeTimeline();
    clock = 9000;
    recordEvent('marker', 'not flushed yet');
    expect(currentBeatSeconds()).toBe(8);

    // `refresh()` lands with the server's older copy of the same session.
    hydrateTimeline(serverCopy, { recording: true });

    const labels = getTimelineEvents().map((e) => e.label);
    expect(labels).toContain('not flushed yet');
    expect(labels).toContain('flushed');
    expect(getTimelineEvents().map((e) => e.at)).toEqual(
      [...getTimelineEvents().map((e) => e.at)].sort((a, b) => a - b),
    );
    // Still anchored at 1000ms — not rewound to the server's last stamp.
    expect(currentBeatSeconds()).toBe(8);
    const next = recordEvent('marker', 'after');
    expect(next?.at).toBe(8);

    // A different session re-anchors to its own last beat.
    hydrateTimeline([{ id: 'other-1', at: 30, kind: 'marker', label: 'theirs' }], {
      recording: true,
    });
    expect(currentBeatSeconds()).toBe(30);
    nowSpy.mockRestore();
  });

  it('does not merge a previous interview whose beat ids overlap the next one', () => {
    const beats = (n: number, label: string): TimelineEvent[] =>
      Array.from({ length: n }, (_, i) => ({ id: `ev${i}`, at: i, kind: 'question', label }));
    hydrateTimeline(beats(5, 'A'), { sessionId: 'session-a' });
    hydrateTimeline(beats(3, 'B'), { sessionId: 'session-b' });
    expect(getTimelineEvents().map((e) => e.label)).toEqual(['B', 'B', 'B']);
    // A re-read of the same session still merges.
    recordEvent('marker', 'local');
    hydrateTimeline(beats(3, 'B'), { sessionId: 'session-b' });
    expect(getTimelineEvents()).toHaveLength(3);
    startRecording();
    recordEvent('marker', 'unflushed');
    hydrateTimeline(beats(3, 'B'), { sessionId: 'session-b', recording: true });
    expect(getTimelineEvents().map((e) => e.label)).toContain('unflushed');
  });

  it('does not reissue ids that a trimmed hydrate already used', () => {
    const persisted: TimelineEvent[] = Array.from({ length: 3 }, (_, i) => ({
      id: `ev${900 + i}`,
      at: i,
      kind: 'candidate',
      label: `old ${i}`,
    }));
    hydrateTimeline(persisted, { recording: true });
    const fresh = recordEvent('marker', 'new');
    expect(fresh?.id).toBe('ev903');
  });
});
