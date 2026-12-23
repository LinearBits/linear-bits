// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { clearTimeline, hydrateTimeline, type TimelineEvent } from './sessionTimeline';
import {
  __resetRecordingLibraryForTests,
  __setRecordingBackendForTests,
  saveTake,
  setRecordingScope,
} from './recording/recordingLibrary';
import { TimelinePanelBody } from './TimelinePanelBody';

const recorder = vi.hoisted(() => ({ status: 'idle' as string }));

vi.mock('./recording/audioRecorder', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./recording/audioRecorder')>()),
  useRecorderStatus: () => recorder.status,
}));

type Backend = NonNullable<Parameters<typeof __setRecordingBackendForTests>[0]>;
type Rec = Parameters<Backend['put']>[0];

function fakeBackend(): Backend {
  const rows = new Map<string, Rec>();
  return {
    available: true,
    async put(rec) {
      rows.set(rec.id, rec);
    },
    async listBySession(sessionId, { limit, identityEpoch }) {
      return [...rows.values()]
        .filter((r) => r.sessionId === sessionId && r.identityEpoch === identityEpoch)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit)
        .map(({ blob: _blob, ...summary }) => summary);
    },
    async get(id) {
      return rows.get(id) ?? null;
    },
    async remove(id) {
      rows.delete(id);
    },
    async removeBySession(sessionId) {
      for (const [id, row] of rows) if (row.sessionId === sessionId) rows.delete(id);
    },
  };
}

let runtime: AppRuntime;

function seedBeats(count: number): void {
  const beats: TimelineEvent[] = Array.from({ length: count }, (_, index) => ({
    id: `ev${index}`,
    at: index * 7,
    kind: index % 50 === 0 ? 'marker' : 'candidate',
    label: `Beat ${index}`,
  }));
  act(() => hydrateTimeline(beats, undefined, runtime));
}

beforeEach(() => {
  runtime = createTestRuntime();
  clearTimeline(undefined, runtime);
  recorder.status = 'idle';
});

afterEach(() => {
  cleanup();
  clearTimeline(undefined, runtime);
  __resetRecordingLibraryForTests(runtime);
  __setRecordingBackendForTests(null, runtime);
  vi.unstubAllGlobals();
});

const wrap = (ui: React.ReactElement) => <RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>;

describe('TimelinePanelBody', () => {
  it('keeps the rendered beat rows and scrubber stops bounded in a full log', () => {
    seedBeats(500);
    const { container } = render(wrap(<TimelinePanelBody />));

    const rows = container.querySelectorAll('.interview-timeline-row');
    expect(rows).toHaveLength(100);
    expect(rows[0]?.textContent).toContain('Beat 499');
    const stops = container.querySelectorAll('button[title*="Beat "]');
    expect(stops.length).toBeGreaterThan(0);
    expect(stops.length).toBeLessThanOrEqual(121);
    // A marker the host placed still gets its own stop in a crowded bucket.
    expect(container.querySelector('button[title*="Beat 250"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show 100 older beats' }));
    expect(container.querySelectorAll('.interview-timeline-row')).toHaveLength(200);
  });

  it('labels scrubber stops for assistive tech with a padded hit area', () => {
    seedBeats(3);
    const { container } = render(wrap(<TimelinePanelBody />));
    const stop = container.querySelector<HTMLButtonElement>('button[title*="Beat 1"]')!;
    expect(stop.getAttribute('aria-label')).toBe(stop.title);
    expect(stop.className).toContain('before:-inset-[7px]');
  });

  it('seeks the newest saved take by its beat offset when no transient take exists', async () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:saved'), revokeObjectURL: vi.fn() }),
    );
    __setRecordingBackendForTests(fakeBackend(), runtime);
    setRecordingScope({ sessionId: 's1', identityEpoch: 'owner' }, runtime);
    await saveTake(
      {
        sessionId: 's1',
        identityEpoch: 'owner',
        blob: new Blob(['x'.repeat(8)], { type: 'audio/webm' }),
        mimeType: 'audio/webm',
        sizeBytes: 8,
        durationSec: 30,
        beatOffsetSec: 4,
        createdAt: 100,
      },
      runtime,
    );
    act(() =>
      hydrateTimeline(
        [
          { id: 'ev0', at: 2, kind: 'marker', label: 'Before the mic' },
          { id: 'ev1', at: 10, kind: 'marker', label: 'Later beat' },
        ],
        undefined,
        runtime,
      ),
    );
    const { container } = render(wrap(<TimelinePanelBody />));
    expect(screen.getByText('Session audio')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Load audio' }));
    await waitFor(() =>
      expect(container.querySelector('audio')?.getAttribute('src')).toBe('blob:saved'),
    );
    const audio = container.querySelector('audio') as HTMLAudioElement & {
      play?: () => Promise<void>;
    };
    audio.play = vi.fn().mockResolvedValue(undefined);
    expect(screen.getByRole('link', { name: /Download/ }).getAttribute('href')).toBe('blob:saved');

    const row = (label: string) =>
      [...container.querySelectorAll<HTMLButtonElement>('.interview-timeline-row')].find((b) =>
        b.textContent?.includes(label),
      )!;
    fireEvent.click(row('Later beat'));
    expect(audio.currentTime).toBe(6);

    // A beat stamped before the mic joined never seeks.
    fireEvent.click(row('Before the mic'));
    expect(audio.currentTime).toBe(6);
  });

  it('disables Clear while a take is recording', () => {
    seedBeats(3);
    recorder.status = 'recording';
    render(wrap(<TimelinePanelBody />));
    const clear = screen.getByRole('button', { name: 'Clear' }) as HTMLButtonElement;
    expect(clear.disabled).toBe(true);
    fireEvent.click(clear);
    expect(screen.queryByText(/Clear the timeline\?/)).toBeNull();
  });

  it('says a search found nothing instead of calling a full timeline empty', () => {
    seedBeats(3);
    render(wrap(<TimelinePanelBody />));
    fireEvent.change(screen.getByPlaceholderText('Search beats…'), { target: { value: 'zzz' } });
    expect(screen.getByText('No matching beats')).toBeTruthy();
    expect(screen.queryByText('No beats yet')).toBeNull();
  });

  it('pages search matches from the newest', () => {
    seedBeats(500);
    const { container } = render(wrap(<TimelinePanelBody />));

    fireEvent.change(screen.getByPlaceholderText('Search beats…'), { target: { value: 'Beat 4' } });

    const rows = container.querySelectorAll('.interview-timeline-row');
    expect(rows).toHaveLength(100);
    expect(rows[0]?.textContent).toContain('Beat 499');
    expect(screen.getByRole('button', { name: /older beats?$/ })).toBeTruthy();
  });
});
