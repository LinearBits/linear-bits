// @vitest-environment happy-dom

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordMenu } from './RecordMenu';

const mocks = vi.hoisted(() => ({
  authUserId: 'account-a',
  audioEnabled: false,
  libraryEnabled: true,
  deleteTake: vi.fn(),
  discardFailedTake: vi.fn(),
  discardTakeIfEndedAt: vi.fn(),
  ensureFailedTakeUrl: vi.fn(),
  failedTakes: [] as Array<Record<string, unknown>>,
  recorderState: {
    status: 'idle',
    elapsedSec: 0,
    take: null as Record<string, unknown> | null,
    deviceId: null,
    error: null,
  },
  recordEvent: vi.fn(),
  /** RecordMenu renders counted through its per-render recorder read. */
  renders: 0,
  retryFailedTake: vi.fn(),
  ensureTakeUrl: vi.fn(),
  recorderSupported: false,
  saveTake: vi.fn(),
  savedTakes: [
    {
      id: 'take-1',
      createdAt: 1_700_000_000_000,
      durationSec: 12,
      sizeBytes: 128,
      mimeType: 'audio/webm',
      url: 'blob:take-1',
    },
  ] as Array<Record<string, unknown>>,
  sessionId: 'session-1' as string | null,
  setRecordingScope: vi.fn(),
  setTakePlaybackActive: vi.fn(),
  disposeAudioRecorder: vi.fn(),
  triggerDownload: vi.fn(),
  collab: null as null | Record<string, unknown>,
  startAudioRecording: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasCollabOptional: () => mocks.collab,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    userId: mocks.authUserId,
    isAnonymous: false,
    impersonating: false,
  }),
}));

vi.mock('@linearbits/design/components', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('./overlays', () => ({
  ConsolePopover: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div>{children}</div> : null,
}));

vi.mock('@/shell/studioPrimitives', () => ({
  StudioMetaLabel: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

vi.mock('./consoleConfig', () => ({
  useFeatureEnabled: (feature: string) =>
    (feature === 'recordingLibrary' && mocks.libraryEnabled) ||
    (feature === 'audioRecording' && mocks.audioEnabled),
}));

vi.mock('./TransportClock', () => ({ useClockTick: vi.fn() }));

const timeline = vi.hoisted(() => ({
  recording: false,
  events: [] as Array<{ kind: string }>,
  listeners: new Set<() => void>(),
  emit: () => timeline.listeners.forEach((listener) => listener()),
}));

vi.mock('./sessionTimeline', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    currentBeatSeconds: () => 0,
    getTimelineEvents: () => timeline.events,
    recordEvent: (...args: unknown[]) => mocks.recordEvent(...args),
    startRecording: vi.fn(),
    stopRecording: vi.fn(),
    useTimelineRecording: () =>
      useSyncExternalStore(
        (listener: () => void) => {
          timeline.listeners.add(listener);
          return () => timeline.listeners.delete(listener);
        },
        () => timeline.recording,
      ),
  };
});

vi.mock('./StudioSessionProvider', () => ({
  useStudioSessionActions: () => ({ sessionId: mocks.sessionId }),
  useStudioSessionData: () => ({ brief: { candidate: 'Ada' } }),
}));

vi.mock('./recording/audioRecorder', () => ({
  clearRecorderError: vi.fn(),
  discardTake: vi.fn(),
  discardTakeIfEndedAt: (...args: unknown[]) => mocks.discardTakeIfEndedAt(...args),
  disposeAudioRecorder: (...args: unknown[]) => mocks.disposeAudioRecorder(...args),
  fmtRecClock: () => '00:00',
  listMicrophones: vi.fn().mockResolvedValue([]),
  pauseAudioRecording: vi.fn(),
  recorderSupported: () => mocks.recorderSupported,
  resumeAudioRecording: vi.fn(),
  setRecorderDevice: vi.fn(),
  startAudioRecording: (...args: unknown[]) => mocks.startAudioRecording(...args),
  stopAudioRecording: vi.fn(),
  takeFilename: () => 'take.webm',
  useRecorderStatus: () => {
    mocks.renders += 1;
    return mocks.recorderState.status;
  },
  useRecorderTake: () => mocks.recorderState.take,
  useRecorderDeviceId: () => mocks.recorderState.deviceId,
  useRecorderError: () => mocks.recorderState.error,
  useRecorderElapsedSec: () => mocks.recorderState.elapsedSec,
  useRecorderLevel: () => 0,
}));

vi.mock('./recording/recordingLibrary', () => ({
  deleteTake: (...args: unknown[]) => mocks.deleteTake(...args),
  discardFailedTake: (...args: unknown[]) => mocks.discardFailedTake(...args),
  ensureFailedTakeUrl: (...args: unknown[]) => mocks.ensureFailedTakeUrl(...args),
  ensureTakeUrl: (...args: unknown[]) => mocks.ensureTakeUrl(...args),
  getFailedRecordingTakes: () => mocks.failedTakes,
  loadMoreRecordingTakes: vi.fn(),
  recordingLibrarySupported: () => true,
  retryFailedTake: (...args: unknown[]) => mocks.retryFailedTake(...args),
  saveTake: (...args: unknown[]) => mocks.saveTake(...args),
  setRecordingScope: (...args: unknown[]) => mocks.setRecordingScope(...args),
  setTakePlaybackActive: (...args: unknown[]) => mocks.setTakePlaybackActive(...args),
  triggerDownload: (...args: unknown[]) => mocks.triggerDownload(...args),
  useRecordingLibraryHasMore: () => false,
  useFailedRecordingTakes: () => mocks.failedTakes,
  useSavedTakes: () => mocks.savedTakes,
}));

describe('RecordMenu', () => {
  beforeEach(() => {
    mocks.authUserId = 'account-a';
    mocks.deleteTake.mockReset();
    mocks.audioEnabled = false;
    mocks.libraryEnabled = true;
    mocks.discardFailedTake.mockReset();
    mocks.discardTakeIfEndedAt.mockReset();
    mocks.disposeAudioRecorder.mockReset();
    mocks.ensureFailedTakeUrl.mockReset();
    mocks.ensureTakeUrl.mockReset();
    mocks.retryFailedTake.mockReset();
    mocks.recorderSupported = false;
    mocks.saveTake.mockReset();
    mocks.saveTake.mockResolvedValue(true);
    mocks.savedTakes = [
      {
        id: 'take-1',
        createdAt: 1_700_000_000_000,
        durationSec: 12,
        sizeBytes: 128,
        mimeType: 'audio/webm',
        url: 'blob:take-1',
      },
    ];
    mocks.sessionId = 'session-1';
    mocks.setRecordingScope.mockReset();
    mocks.setTakePlaybackActive.mockReset();
    mocks.triggerDownload.mockReset();
    mocks.failedTakes = [];
    mocks.recorderState.take = null;
    mocks.recordEvent.mockReset();
    mocks.renders = 0;
    timeline.recording = false;
    timeline.events = [];
    mocks.collab = null;
    mocks.startAudioRecording.mockReset().mockResolvedValue(true);
    mocks.recorderState.status = 'idle';
  });

  it('asks the host to tell the candidate before the first take, and flags the room while it records', async () => {
    mocks.audioEnabled = true;
    mocks.recorderSupported = true;
    let runtime: Record<string, unknown> = { recording: false };
    const patchInterviewRuntime = vi.fn(
      (reduce: (r: Record<string, unknown>) => Record<string, unknown>) => {
        runtime = reduce(runtime);
      },
    );
    mocks.collab = {
      isCollaborating: true,
      isHost: true,
      room: 'CONSENT1',
      session: { kind: 'interview' },
      patchInterviewRuntime,
    };
    const view = render(<RecordMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Record the interview' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Record with microphone' }));
    expect(mocks.startAudioRecording).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'I’ve told them — record' }));
    expect(mocks.startAudioRecording).toHaveBeenCalledTimes(1);

    mocks.recorderState.status = 'recording';
    view.rerender(<RecordMenu />);
    expect(runtime.recording).toBe(true);
  });

  it('ignores non-marker beats and still numbers markers from the log', () => {
    render(<RecordMenu />);
    const rendersAfterMount = mocks.renders;

    // A host beat or candidate interaction replaces the events array without
    // touching the recording flag: the always-mounted cluster must not re-render.
    act(() => {
      timeline.events = [...timeline.events, { kind: 'candidate' }];
      timeline.emit();
    });
    expect(mocks.renders).toBe(rendersAfterMount);

    act(() => {
      timeline.recording = true;
      timeline.emit();
    });
    expect(mocks.renders).toBeGreaterThan(rendersAfterMount);
    fireEvent.click(screen.getByRole('button', { name: 'Drop a timeline marker' }));
    expect(mocks.recordEvent).toHaveBeenLastCalledWith(
      'marker',
      'Marker 1',
      undefined,
      expect.anything(),
    );

    act(() => {
      timeline.events = [...timeline.events, { kind: 'marker' }];
      timeline.emit();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Drop a timeline marker' }));
    expect(mocks.recordEvent).toHaveBeenLastCalledWith(
      'marker',
      'Marker 2',
      undefined,
      expect.anything(),
    );
  });

  it('keeps a saved take visible and reports a backend delete failure', async () => {
    mocks.deleteTake.mockResolvedValue(false);
    render(<RecordMenu />);

    fireEvent.click(screen.getByRole('button', { name: 'Record the interview' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete take' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/could not delete/i);
    });
    expect(mocks.deleteTake).toHaveBeenCalledWith('take-1', expect.anything());
    expect(screen.getByRole('button', { name: 'Delete take' })).toBeTruthy();
  });

  it('loads saved audio only after the learner requests it', () => {
    mocks.savedTakes = [{ ...mocks.savedTakes[0]!, url: '' }];
    render(<RecordMenu />);

    fireEvent.click(screen.getByRole('button', { name: 'Record the interview' }));
    expect(mocks.ensureTakeUrl).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Load audio' }));
    expect(mocks.ensureTakeUrl).toHaveBeenCalledWith('take-1', expect.anything());
  });

  it('pauses the earlier saved take when another one starts', () => {
    mocks.savedTakes.push({
      ...mocks.savedTakes[0]!,
      id: 'take-2',
      createdAt: 1_700_000_000_001,
      url: 'blob:take-2',
    });
    render(<RecordMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Record the interview' }));
    const players = screen.getByTestId('studio-recording-library').querySelectorAll('audio');
    const first = players[0]!;
    const second = players[1]!;
    const pauseFirst = vi.spyOn(first, 'pause');

    fireEvent.play(first);
    fireEvent.play(second);

    expect(pauseFirst).toHaveBeenCalledOnce();
    expect(mocks.setTakePlaybackActive).toHaveBeenCalledWith('take-2', true, expect.anything());
  });

  it('retains a failed finished take with recovery actions', async () => {
    const blob = new Blob(['audio'], { type: 'audio/webm' });
    mocks.recorderState.take = {
      url: 'blob:recorder',
      blob,
      mimeType: 'audio/webm',
      sizeBytes: blob.size,
      durationSec: 12,
      beatOffsetSec: 0,
      endedAt: 1_700_000_000_000,
    };
    mocks.saveTake.mockImplementation(async () => {
      mocks.failedTakes = [
        {
          id: 'failed-1',
          sessionId: 'session-1',
          url: 'blob:failed',
          mimeType: 'audio/webm',
          sizeBytes: blob.size,
          durationSec: 12,
          createdAt: 1_700_000_000_000,
        },
      ];
      return false;
    });
    mocks.retryFailedTake.mockResolvedValue(false);
    const first = render(<RecordMenu />);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/could not be saved/i);
    });
    const failed = within(screen.getByTestId('studio-failed-recordings'));
    expect(failed.getByRole('button', { name: 'Retry save' })).toBeTruthy();
    expect(failed.getByRole('link', { name: 'Download' }).getAttribute('href')).toBe('blob:failed');
    expect(failed.getByRole('button', { name: 'Discard unsaved take' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/still could not be saved/i);
    });

    first.unmount();
    expect(mocks.disposeAudioRecorder).toHaveBeenCalled();
    mocks.recorderState.take = null;
    render(<RecordMenu />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Unsaved recording — open recovery controls' }),
    );
    expect(screen.getByRole('button', { name: 'Retry save' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Discard unsaved take' }));
    expect(mocks.discardFailedTake).toHaveBeenCalledWith('failed-1', expect.anything());
    expect(mocks.discardTakeIfEndedAt).toHaveBeenCalledWith(1_700_000_000_000, expect.anything());
  });

  it('keeps an unretained failed take visible with an explicit download warning', async () => {
    const blob = new Blob(['audio'], { type: 'audio/webm' });
    mocks.savedTakes = [];
    mocks.recorderState.take = {
      url: 'blob:recorder-only',
      blob,
      mimeType: 'audio/webm',
      sizeBytes: blob.size,
      durationSec: 12,
      beatOffsetSec: 0,
      endedAt: 1_700_000_000_050,
    };
    mocks.saveTake.mockResolvedValue(false);

    render(<RecordMenu />);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/could not enter recovery memory/i);
    });
    expect(screen.queryByTestId('studio-failed-recordings')).toBeNull();
    expect(screen.getByText('Last take')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Download' }).getAttribute('href')).toBe(
      'blob:recorder-only',
    );
  });

  it('does not start another microphone take while failed audio is retained', async () => {
    mocks.audioEnabled = true;
    mocks.recorderSupported = true;
    mocks.failedTakes = [
      {
        id: 'failed-1',
        sessionId: 'session-1',
        url: 'blob:failed',
        mimeType: 'audio/webm',
        sizeBytes: 5,
        durationSec: 2,
        createdAt: 1_700_000_000_000,
      },
    ];
    render(<RecordMenu />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Unsaved recording — open recovery controls' }),
    );

    await waitFor(() => {
      expect(
        (
          screen.getByRole('button', {
            name: 'Recover the unsaved take first',
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(true);
    });
  });

  it('does not replace a finished take while its library save is pending', async () => {
    mocks.audioEnabled = true;
    mocks.recorderSupported = true;
    const blob = new Blob(['audio'], { type: 'audio/webm' });
    mocks.recorderState.take = {
      url: 'blob:pending',
      blob,
      mimeType: 'audio/webm',
      sizeBytes: blob.size,
      durationSec: 2,
      beatOffsetSec: 0,
      endedAt: 1_700_000_000_100,
    };
    mocks.saveTake.mockReturnValue(new Promise(() => undefined));
    render(<RecordMenu />);

    fireEvent.click(screen.getByRole('button', { name: 'Record the interview' }));

    await waitFor(() => {
      expect(
        (
          screen.getByRole('button', {
            name: 'Save or discard the last take first',
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(true);
    });
  });

  it('keeps the recorder alive when prep becomes a live session', () => {
    mocks.sessionId = null;
    const view = render(<RecordMenu />);
    expect(mocks.setRecordingScope).toHaveBeenLastCalledWith(null, expect.anything());

    // Start live room: the provider hands out the new session id. A mic
    // rehearsal in flight must survive the flip.
    mocks.sessionId = 'session-1';
    view.rerender(<RecordMenu />);
    expect(mocks.disposeAudioRecorder).not.toHaveBeenCalled();
    expect(mocks.setRecordingScope).toHaveBeenLastCalledWith(
      {
        sessionId: 'session-1',
        identityEpoch: 'account:account-a:self',
      },
      expect.anything(),
    );

    view.unmount();
    expect(mocks.disposeAudioRecorder).toHaveBeenCalledOnce();
    expect(mocks.setRecordingScope).toHaveBeenLastCalledWith(null, expect.anything());
  });

  it('disposes the recorder when the account changes', () => {
    const view = render(<RecordMenu />);
    mocks.authUserId = 'account-b';
    view.rerender(<RecordMenu />);
    expect(mocks.disposeAudioRecorder).toHaveBeenCalledOnce();
  });

  it('persists the beat offset with a saved take', async () => {
    const blob = new Blob(['audio'], { type: 'audio/webm' });
    mocks.recorderState.take = {
      url: 'blob:offset',
      blob,
      mimeType: 'audio/webm',
      sizeBytes: blob.size,
      durationSec: 12,
      beatOffsetSec: 4,
      endedAt: 1_700_000_000_300,
    };
    render(<RecordMenu />);
    await waitFor(() => {
      expect(mocks.saveTake).toHaveBeenCalledWith(
        expect.objectContaining({ beatOffsetSec: 4 }),
        expect.anything(),
      );
    });
  });

  it('loads a saved take and downloads it from an anchor that has no URL yet', async () => {
    mocks.savedTakes = [{ ...mocks.savedTakes[0]!, url: '' }];
    mocks.ensureTakeUrl.mockResolvedValue('blob:take-1');
    render(<RecordMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Record the interview' }));

    const link = within(screen.getByTestId('studio-recording-library')).getByText('Download');
    fireEvent.click(link);
    expect(mocks.ensureTakeUrl).toHaveBeenCalledWith('take-1', expect.anything());
    await waitFor(() =>
      expect(mocks.triggerDownload).toHaveBeenCalledWith('blob:take-1', 'take.webm'),
    );
  });

  it('tells a host without the library to download the last take, and shows one beat stop', () => {
    mocks.audioEnabled = true;
    mocks.recorderSupported = true;
    mocks.libraryEnabled = false;
    const blob = new Blob(['audio'], { type: 'audio/webm' });
    mocks.recorderState.take = {
      url: 'blob:no-library',
      blob,
      mimeType: 'audio/webm',
      sizeBytes: blob.size,
      durationSec: 2,
      beatOffsetSec: 0,
      endedAt: 1_700_000_000_400,
    };
    render(<RecordMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Record the interview' }));
    expect(
      screen.getByRole('button', { name: 'Download or discard the last take first' }),
    ).toBeTruthy();

    act(() => {
      timeline.recording = true;
      timeline.emit();
    });
    expect(screen.getAllByRole('button', { name: /Stop the beat timeline/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Beats only/ })).toBeNull();
  });

  it('ignores a failed save completion after the recording owner changes', async () => {
    const blob = new Blob(['audio'], { type: 'audio/webm' });
    mocks.recorderState.take = {
      url: 'blob:pending-owner-a',
      blob,
      mimeType: 'audio/webm',
      sizeBytes: blob.size,
      durationSec: 2,
      beatOffsetSec: 0,
      endedAt: 1_700_000_000_200,
    };
    let resolveSave!: (saved: boolean) => void;
    mocks.saveTake.mockReturnValue(
      new Promise<boolean>((resolve) => {
        resolveSave = resolve;
      }),
    );
    const view = render(<RecordMenu />);

    await waitFor(() => {
      expect(mocks.saveTake).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: 'session-1',
          identityEpoch: 'account:account-a:self',
        }),
        expect.anything(),
      );
    });

    mocks.authUserId = 'account-b';
    view.rerender(<RecordMenu />);
    await waitFor(() => {
      expect(mocks.setRecordingScope).toHaveBeenCalledWith(
        {
          sessionId: 'session-1',
          identityEpoch: 'account:account-b:self',
        },
        expect.anything(),
      );
    });
    await act(async () => {
      resolveSave(false);
      await Promise.resolve();
    });

    expect(screen.queryByRole('alert')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Record the interview' }).getAttribute('aria-expanded'),
    ).toBe('false');
  });
});
