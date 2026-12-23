import { useEffect, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { DownloadIcon, Trash2Icon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { discardTake, fmtRecClock, takeFilename } from './recording/audioRecorder';
import {
  ensureFailedTakeUrl,
  ensureTakeUrl,
  loadMoreRecordingTakes,
  setTakePlaybackActive,
  triggerDownload,
} from './recording/recordingLibrary';

export const RECORD_MENU_ACTION =
  'inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-theme border border-border bg-secondary font-medium text-ink2 transition-colors hover:bg-muted hover:text-ink disabled:opacity-40';

/** Compact timestamp for a saved take, e.g. "Jul 15, 2:14 PM". */
function fmtTakeTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function SavedTakeAudio({
  id,
  url,
  onStart,
  onStop,
}: {
  id: string;
  url: string;
  onStart: (audio: HTMLAudioElement) => void;
  onStop: (audio: HTMLAudioElement) => void;
}) {
  const runtime = useAppRuntime();
  const activeAudio = useRef<HTMLAudioElement | null>(null);
  useEffect(
    () => () => {
      setTakePlaybackActive(id, false, runtime);
      if (activeAudio.current) onStop(activeAudio.current);
    },
    [id, onStop, runtime],
  );
  const stop = (audio: HTMLAudioElement) => {
    setTakePlaybackActive(id, false, runtime);
    if (activeAudio.current === audio) activeAudio.current = null;
    onStop(audio);
  };
  if (!url) {
    return (
      <button
        tabIndex={0}
        type="button"
        onClick={() => void ensureTakeUrl(id, runtime)}
        className={cn(RECORD_MENU_ACTION, 'w-full', chromeText.xs)}
      >
        Load audio
      </button>
    );
  }
  return (
    <audio
      controls
      src={url}
      className="h-8 w-full"
      preload="none"
      onPlay={(event) => {
        activeAudio.current = event.currentTarget;
        onStart(event.currentTarget);
        setTakePlaybackActive(id, true, runtime);
      }}
      onPause={(event) => stop(event.currentTarget)}
      onEnded={(event) => stop(event.currentTarget)}
    />
  );
}

function FailedTakeAudio({ id, url }: { id: string; url: string }) {
  const runtime = useAppRuntime();
  useEffect(() => {
    if (!url) ensureFailedTakeUrl(id, runtime);
  }, [id, url, runtime]);
  return <audio controls src={url || undefined} className="h-8 w-full" preload="metadata" />;
}

export function RecordMenuTakesSection({
  showLastTake,
  lastTake,
  candidateName,
  failedTakes,
  libraryError,
  libraryReady,
  savedTakes,
  hasMoreSavedTakes,
  onRetryTake,
  onDiscardUnsavedTake,
  onRemoveSavedTake,
  onSavedStart,
  onSavedStop,
}: {
  showLastTake: boolean;
  lastTake: {
    url: string;
    durationSec: number;
    sizeBytes: number;
    mimeType: string;
    endedAt: number;
  } | null;
  candidateName: string | undefined;
  failedTakes: ReadonlyArray<{
    id: string;
    url: string;
    durationSec: number;
    sizeBytes: number;
    mimeType: string;
    createdAt: number;
  }>;
  libraryError: string | null;
  libraryReady: boolean;
  savedTakes: ReadonlyArray<{
    id: string;
    url: string;
    durationSec: number;
    sizeBytes: number;
    mimeType: string;
    createdAt: number;
  }>;
  hasMoreSavedTakes: boolean;
  onRetryTake: (id: string) => void;
  onDiscardUnsavedTake: (id: string) => void;
  onRemoveSavedTake: (id: string) => void;
  onSavedStart: (audio: HTMLAudioElement) => void;
  onSavedStop: (audio: HTMLAudioElement) => void;
}) {
  const runtime = useAppRuntime();
  return (
    <>
      {showLastTake && lastTake ? (
        <div className="flex flex-col gap-1.5 rounded-theme border border-border bg-muted/40 p-2">
          <div className="flex items-center justify-between gap-2">
            <StudioMetaLabel>Last take</StudioMetaLabel>
            <span className={cn('font-mono text-muted-foreground', chromeText['2xs'])}>
              {fmtRecClock(lastTake.durationSec)} · {(lastTake.sizeBytes / 1_000_000).toFixed(1)}MB
            </span>
          </div>
          <audio controls src={lastTake.url} className="h-8 w-full" preload="metadata" />
          <div className="flex items-center gap-1.5">
            <a
              href={lastTake.url}
              download={takeFilename(candidateName, lastTake.mimeType, lastTake.endedAt)}
              className={cn(RECORD_MENU_ACTION, chromeText.xs)}
            >
              <DownloadIcon className="h-3.5 w-3.5" /> Download
            </a>
            <Tooltip label="Discard take">
              <button
                tabIndex={0}
                type="button"
                onClick={() => discardTake(runtime)}
                aria-label="Discard take"
                className={cn(
                  'grid h-8 w-9 shrink-0 place-items-center rounded-theme border border-border bg-secondary text-muted-foreground transition-colors hover:bg-badbg hover:text-bad',
                )}
              >
                <Trash2Icon className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </div>
        </div>
      ) : null}

      {failedTakes.length > 0 ? (
        <div className="flex flex-col gap-1.5" data-testid="studio-failed-recordings">
          <p
            role="alert"
            className={cn('rounded-theme bg-badbg px-2 py-1.5 text-bad', chromeText.xs)}
          >
            {libraryError ??
              'A finished take is not saved. Retry, download a copy, or discard it before closing this tab.'}
          </p>
          {failedTakes.map((take) => (
            <div
              key={take.id}
              className="flex flex-col gap-1.5 rounded-theme border border-bad/40 bg-badbg/40 p-2"
            >
              <div className="flex items-center justify-between gap-2">
                <StudioMetaLabel>Unsaved take</StudioMetaLabel>
                <span className={cn('font-mono text-muted-foreground', chromeText['2xs'])}>
                  {fmtRecClock(take.durationSec)} · {(take.sizeBytes / 1_000_000).toFixed(1)}MB
                </span>
              </div>
              <FailedTakeAudio id={take.id} url={take.url} />
              <div className="flex items-center gap-1.5">
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => onRetryTake(take.id)}
                  className={cn(RECORD_MENU_ACTION, chromeText.xs)}
                >
                  Retry save
                </button>
                <a
                  href={take.url || undefined}
                  download={takeFilename(undefined, take.mimeType, take.createdAt)}
                  onClick={(event) => {
                    if (take.url) return;
                    event.preventDefault();
                    const url = ensureFailedTakeUrl(take.id, runtime);
                    if (url) {
                      triggerDownload(url, takeFilename(undefined, take.mimeType, take.createdAt));
                    }
                  }}
                  className={cn(RECORD_MENU_ACTION, chromeText.xs)}
                >
                  <DownloadIcon className="h-3.5 w-3.5" /> Download
                </a>
                <Tooltip label="Discard unsaved take">
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => onDiscardUnsavedTake(take.id)}
                    aria-label="Discard unsaved take"
                    className="grid h-8 w-9 shrink-0 place-items-center rounded-theme border border-border bg-secondary text-muted-foreground transition-colors hover:bg-badbg hover:text-bad"
                  >
                    <Trash2Icon className="h-3.5 w-3.5" />
                  </button>
                </Tooltip>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {libraryReady && savedTakes.length > 0 ? (
        <div className="flex flex-col gap-1.5" data-testid="studio-recording-library">
          <div className="flex items-center justify-between gap-2">
            <StudioMetaLabel>Saved takes</StudioMetaLabel>
            <span className={cn('text-muted-foreground', chromeText['2xs'])}>
              {savedTakes.length}
            </span>
          </div>
          {libraryError && failedTakes.length === 0 ? (
            <p
              role="alert"
              className={cn('rounded-theme bg-badbg px-2 py-1.5 text-bad', chromeText.xs)}
            >
              {libraryError}
            </p>
          ) : null}
          <ul className="nowheel flex max-h-56 flex-col gap-1.5 overflow-auto">
            {savedTakes.map((t) => (
              <li
                key={t.id}
                className="flex flex-col gap-1 rounded-theme border border-border bg-muted/40 p-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={cn('truncate text-ink2', chromeText['2xs'])}>
                    {fmtTakeTime(t.createdAt)}
                  </span>
                  <span
                    className={cn('shrink-0 font-mono text-muted-foreground', chromeText['2xs'])}
                  >
                    {fmtRecClock(t.durationSec)} · {(t.sizeBytes / 1_000_000).toFixed(1)}MB
                  </span>
                </div>
                <SavedTakeAudio id={t.id} url={t.url} onStart={onSavedStart} onStop={onSavedStop} />
                <div className="flex items-center gap-1.5">
                  <a
                    href={t.url || undefined}
                    download={takeFilename(candidateName, t.mimeType, t.createdAt)}
                    onClick={(event) => {
                      if (t.url) return;
                      event.preventDefault();
                      const filename = takeFilename(candidateName, t.mimeType, t.createdAt);
                      void ensureTakeUrl(t.id, runtime).then((url) => {
                        if (url) triggerDownload(url, filename);
                      });
                    }}
                    className={cn(RECORD_MENU_ACTION, chromeText.xs)}
                  >
                    <DownloadIcon className="h-3.5 w-3.5" /> Download
                  </a>
                  <Tooltip label="Delete take">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => onRemoveSavedTake(t.id)}
                      aria-label="Delete take"
                      className="grid h-8 w-9 shrink-0 place-items-center rounded-theme border border-border bg-secondary text-muted-foreground transition-colors hover:bg-badbg hover:text-bad"
                    >
                      <Trash2Icon className="h-3.5 w-3.5" />
                    </button>
                  </Tooltip>
                </div>
              </li>
            ))}
          </ul>
          {hasMoreSavedTakes ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => void loadMoreRecordingTakes(runtime)}
              className={cn(RECORD_MENU_ACTION, 'w-full', chromeText.xs)}
            >
              Load 20 more
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
