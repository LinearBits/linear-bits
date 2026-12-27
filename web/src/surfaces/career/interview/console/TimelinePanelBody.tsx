import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  CircleIcon,
  DownloadIcon,
  FlagIcon,
  SearchIcon,
  SkipForwardIcon,
  UserRoundCheckIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useFeatureEnabled } from './consoleConfig';
import { StudioEmpty, StudioMetaLabel } from '@/shell/studioPrimitives';
import {
  clearTimeline,
  getCandidateBeatCount,
  recordEvent,
  startRecording,
  stopRecording,
  useSessionTimeline,
  type TimelineEvent,
} from './sessionTimeline';
import {
  fmtRecClock,
  takeFilename,
  useRecorderStatus,
  useRecorderTake,
} from './recording/audioRecorder';
import {
  ensureTakeUrl,
  recordingLibrarySupported,
  triggerDownload,
  useSavedTakes,
} from './recording/recordingLibrary';
import { formatBeat } from '../clockFormat';
import { useStudioSessionData } from './StudioSessionProvider';
import { isImeComposing } from '@/lib/utils/keyboard';

const TIMELINE_COLOR: Record<string, string> = {
  session: 'var(--bad)',
  marker: 'var(--accent)',
  layout: 'var(--muted-foreground)',
  panel: 'var(--muted-foreground)',
  question: 'var(--good)',
  candidate: 'var(--primary)',
};

/**
 * The log holds up to 500 beats and gains one per interaction. Scrubber stops
 * share a bucket per slice of the bar (10px dots cannot be told apart finer than
 * that), and the list renders the newest page with a control for older ones, so
 * a new beat costs a bounded diff however full the log is.
 */
const SCRUBBER_BUCKETS = 120;
const BEAT_PAGE = 100;

/** Which beat speaks for a crowded scrubber bucket: what the host placed wins. */
const KIND_PRIORITY: Record<TimelineEvent['kind'], number> = {
  marker: 5,
  session: 4,
  question: 3,
  panel: 2,
  layout: 1,
  candidate: 0,
};

interface ScrubberStop {
  event: TimelineEvent;
  count: number;
}

function scrubberStops(events: readonly TimelineEvent[], maxAt: number): ScrubberStop[] {
  const buckets = new Map<number, ScrubberStop>();
  for (const event of events) {
    // Clamped so a hydrated log with out-of-order stamps cannot mint extra stops.
    const slot = Math.round((event.at / maxAt) * SCRUBBER_BUCKETS);
    const bucket = Math.min(SCRUBBER_BUCKETS, Math.max(0, slot));
    const stop = buckets.get(bucket);
    if (!stop) {
      buckets.set(bucket, { event, count: 1 });
      continue;
    }
    stop.count += 1;
    // Later beats replace earlier ones of the same weight.
    if (KIND_PRIORITY[event.kind] >= KIND_PRIORITY[stop.event.kind]) stop.event = event;
  }
  return Array.from(buckets.values());
}

/** Record toggle + marker input. Owns the marker draft so a keystroke does not re-render the beat list. */
function MarkerComposer({ recording }: { recording: boolean }) {
  const runtime = useAppRuntime();
  const [marker, setMarker] = useState('');

  const addMarker = () => {
    const t = marker.trim();
    if (!t) return;
    recordEvent('marker', t, undefined, runtime);
    setMarker('');
  };

  return (
    <div className="flex items-center gap-1.5">
      <Tooltip label={recording ? 'Stop timeline' : 'Record timeline'}>
        <button
          tabIndex={0}
          type="button"
          aria-label={recording ? 'Stop timeline' : 'Record timeline'}
          aria-pressed={recording}
          onClick={() => (recording ? stopRecording(runtime) : startRecording(runtime))}
          className={cn(
            'grid h-7 w-7 shrink-0 place-items-center rounded-theme border transition-colors',
            recording
              ? 'border-bad/40 bg-badbg text-bad'
              : 'border-border bg-secondary text-muted-foreground hover:text-ink',
          )}
        >
          <CircleIcon className={cn('h-3 w-3', recording && 'fill-current')} />
        </button>
      </Tooltip>
      <input
        value={marker}
        onChange={(e) => setMarker(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !isImeComposing(e) && addMarker()}
        disabled={!recording}
        aria-label="Timeline marker"
        placeholder={recording ? 'Marker…' : 'Record to mark moments'}
        className={cn(
          'min-w-0 flex-1 rounded-theme border border-border bg-secondary px-2 py-1 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)] disabled:opacity-50',
          chromeText.xs,
        )}
      />
      <Tooltip label="Add marker">
        <button
          tabIndex={0}
          type="button"
          onClick={addMarker}
          disabled={!recording || !marker.trim()}
          aria-label="Add marker"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-theme bg-primary text-primary-foreground transition disabled:opacity-40"
        >
          <FlagIcon className="h-3.5 w-3.5" />
        </button>
      </Tooltip>
    </div>
  );
}

const TimelineScrubber = memo(function TimelineScrubber({
  events,
  maxAt,
  activeAt,
  onJump,
}: {
  events: TimelineEvent[];
  maxAt: number;
  activeAt: number | null;
  onJump: (e: TimelineEvent) => void;
}) {
  const stops = useMemo(() => scrubberStops(events, maxAt), [events, maxAt]);
  return (
    <div className="flex items-center gap-2 px-0.5">
      <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-primary/70"
          style={{
            width: `${Math.min(100, ((activeAt ?? maxAt) / maxAt) * 100)}%`,
          }}
        />
        {stops.map(({ event: e, count }) => {
          const label = `${formatBeat(e.at)} — ${e.label}${count > 1 ? ` (+${count - 1} nearby)` : ''}`;
          return (
            <button
              tabIndex={0}
              key={e.id}
              type="button"
              title={label}
              aria-label={label}
              onClick={() => onJump(e)}
              // 10px dot, 24px hit area: the pseudo-element pads the target
              // without growing the dot or the bar.
              className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-card before:absolute before:-inset-[7px] before:content-['']"
              style={{
                left: `${(e.at / maxAt) * 100}%`,
                background: TIMELINE_COLOR[e.kind] ?? 'var(--accent)',
              }}
            />
          );
        })}
      </div>
      <span className={cn('shrink-0 font-mono text-muted-foreground', chromeText['2xs'])}>
        {formatBeat(maxAt)}
      </span>
    </div>
  );
});

const BeatRow = memo(function BeatRow({
  event: e,
  active,
  onJump,
}: {
  event: TimelineEvent;
  active: boolean;
  onJump: (e: TimelineEvent) => void;
}) {
  return (
    <li>
      <button
        tabIndex={0}
        type="button"
        onClick={() => onJump(e)}
        className={cn(
          'interview-timeline-row flex h-7 w-full items-center gap-2 rounded-md px-1.5 text-left transition-colors hover:bg-muted',
          active && 'bg-muted',
        )}
      >
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ background: TIMELINE_COLOR[e.kind] }}
          aria-hidden
        />
        <span className={cn('w-9 shrink-0 font-mono text-muted-foreground', chromeText.xs)}>
          {formatBeat(e.at)}
        </span>
        <span className={cn('min-w-0 flex-1 truncate text-ink2', chromeText.xs)}>{e.label}</span>
        {e.panelId ? <SkipForwardIcon className="h-3 w-3 shrink-0 text-muted-foreground" /> : null}
      </button>
    </li>
  );
});

/** Search box + beat rows. Owns the query so a keystroke re-renders only this list. */
const BeatSearchList = memo(function BeatSearchList({
  events,
  activeId,
  onJump,
}: {
  events: TimelineEvent[];
  activeId: string | null;
  onJump: (e: TimelineEvent) => void;
}) {
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(BEAT_PAGE);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? events.filter((e) => e.label.toLowerCase().includes(q)) : events;
  }, [events, query]);
  const filtered = useMemo(() => matches.slice(-shown).reverse(), [matches, shown]);
  const older = matches.length - filtered.length;

  return (
    <>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShown(BEAT_PAGE);
          }}
          aria-label="Search beats"
          placeholder="Search beats…"
          className={cn(
            'h-7 w-full rounded-theme border border-border bg-secondary pl-7 pr-2 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
            chromeText.xs,
          )}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {filtered.length === 0 ? (
          // A search with no hits is not an empty timeline: saying "no beats
          // yet" over a full log sent hosts looking for a recording that stopped.
          events.length > 0 ? (
            <StudioEmpty
              title="No matching beats"
              description="No beat label contains that text. Clear the search to see every beat."
              icon={SearchIcon}
              className="py-4"
            />
          ) : (
            <StudioEmpty
              title="No beats yet"
              description="Timeline moments appear here as the session runs."
              icon={FlagIcon}
              className="py-4"
            />
          )
        ) : (
          <>
            <ul className="flex flex-col gap-0.5">
              {filtered.map((e) => (
                <BeatRow key={e.id} event={e} active={activeId === e.id} onJump={onJump} />
              ))}
            </ul>
            {older > 0 ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => setShown((count) => count + BEAT_PAGE)}
                className={cn(
                  'mt-1 w-full rounded-md px-1.5 py-1 text-muted-foreground hover:bg-muted hover:text-ink',
                  chromeText.xs,
                )}
              >
                Show {Math.min(older, BEAT_PAGE)} older {older === 1 ? 'beat' : 'beats'}
              </button>
            ) : null}
          </>
        )}
      </div>
    </>
  );
});

/**
 * Timeline scrubber + searchable list + jump CTA.
 * Jump uses a custom event so unit tests can render without ReactFlowProvider.
 */
export function TimelinePanelBody() {
  const runtime = useAppRuntime();
  const { events, recording } = useSessionTimeline();
  // Narrow reads: the recorder ticks once a second through a take and the full
  // session context changes per Notes keystroke.
  const take = useRecorderTake();
  const recorderStatus = useRecorderStatus();
  const session = useStudioSessionData();
  const libraryEnabled = useFeatureEnabled('recordingLibrary');
  const savedTakes = useSavedTakes();
  // With the library on, the transient take is discarded the moment it is
  // saved — the newest saved take IS the session audio. Not while a new take
  // is rolling: the previous take's player would be seeking under a live mic.
  const savedTake =
    !take && recorderStatus === 'idle' && libraryEnabled && recordingLibrarySupported(runtime)
      ? (savedTakes[0] ?? null)
      : null;
  const audioTake = take
    ? {
        id: null,
        url: take.url,
        durationSec: take.durationSec,
        mimeType: take.mimeType,
        beatOffsetSec: take.beatOffsetSec ?? 0,
        createdAt: take.endedAt,
      }
    : savedTake
      ? {
          id: savedTake.id,
          url: savedTake.url,
          durationSec: savedTake.durationSec,
          mimeType: savedTake.mimeType,
          beatOffsetSec: savedTake.beatOffsetSec,
          createdAt: savedTake.createdAt,
        }
      : null;
  const audioUrl = audioTake?.url ?? '';
  const audioOffsetSec = audioTake?.beatOffsetSec ?? 0;
  const audioDurationSec = audioTake?.durationSec ?? 0;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  const maxAt = events.length > 0 ? events[events.length - 1]!.at : 0;
  // From the store's own counter, not the array: the log is capped, so counting
  // the rows would under-report the trail in a long session.
  const candidateInteractions = getCandidateBeatCount();

  const eventById = useMemo(() => new Map(events.map((e) => [e.id, e] as const)), [events]);
  const activeEvent = activeId ? (eventById.get(activeId) ?? null) : null;

  const onJump = useCallback(
    (e: TimelineEvent) => {
      setActiveId(e.id);
      // Beats anchor the take by an offset: audio time = beat time − beatOffsetSec,
      // so a beat stamped before the mic started (or beyond the take) never seeks.
      const audio = audioRef.current;
      if (audio && audioUrl) {
        const pos = e.at - audioOffsetSec;
        if (pos >= 0 && pos <= audioDurationSec) {
          audio.currentTime = pos;
          void audio.play?.()?.catch(() => undefined);
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('studio-jump-beat', { detail: e }));
      }
    },
    [audioUrl, audioOffsetSec, audioDurationSec],
  );
  const recorderBusy = recorderStatus !== 'idle';

  return (
    <div
      className="interview-timeline-node flex h-full min-h-0 flex-col gap-2"
      data-testid="studio-timeline"
    >
      <MarkerComposer recording={recording} />

      {candidateInteractions > 0 ? (
        <div
          className={cn(
            'flex items-center gap-1.5 rounded-theme border border-primary/20 bg-primary/5 px-2 py-1.5 text-ink2',
            chromeText.xs,
          )}
        >
          <UserRoundCheckIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate">
            Candidate trail · {candidateInteractions} interaction
            {candidateInteractions === 1 ? '' : 's'}
          </span>
          <span className={cn('shrink-0 text-muted-foreground', chromeText['2xs'])}>
            Content private
          </span>
        </div>
      ) : null}

      {audioTake ? (
        <div className="flex flex-col gap-1 rounded-theme border border-border bg-muted/40 p-1.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <StudioMetaLabel>Session audio</StudioMetaLabel>
            <span className={cn('font-mono text-muted-foreground', chromeText['2xs'])}>
              {fmtRecClock(audioTake.durationSec)}
            </span>
          </div>
          {audioTake.url ? (
            <audio
              ref={audioRef}
              controls
              src={audioTake.url}
              preload="metadata"
              className="h-8 w-full"
            />
          ) : (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                if (audioTake.id) void ensureTakeUrl(audioTake.id, runtime);
              }}
              className={cn(
                'inline-flex h-8 w-full items-center justify-center rounded-theme border border-border bg-secondary font-medium text-ink2 transition-colors hover:bg-muted hover:text-ink',
                chromeText.xs,
              )}
            >
              Load audio
            </button>
          )}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className={cn('text-muted-foreground', chromeText['2xs'])}>
              Click any beat to jump the audio there.
            </span>
            <a
              href={audioTake.url || undefined}
              download={takeFilename(
                session.brief?.candidate,
                audioTake.mimeType,
                audioTake.createdAt,
              )}
              onClick={(event) => {
                if (audioTake.url || !audioTake.id) return;
                event.preventDefault();
                const filename = takeFilename(
                  session.brief?.candidate,
                  audioTake.mimeType,
                  audioTake.createdAt,
                );
                void ensureTakeUrl(audioTake.id, runtime).then((url) => {
                  if (url) triggerDownload(url, filename);
                });
              }}
              className={cn(
                'inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline',
                chromeText['2xs'],
              )}
            >
              <DownloadIcon className="h-3 w-3" /> Download
            </a>
          </div>
        </div>
      ) : null}

      {maxAt > 0 ? (
        <TimelineScrubber
          events={events}
          maxAt={maxAt}
          activeAt={activeEvent?.at ?? null}
          onJump={onJump}
        />
      ) : null}

      <BeatSearchList events={events} activeId={activeId} onJump={onJump} />

      {events.length > 0 ? (
        confirmingClear ? (
          <div className="flex items-center justify-between gap-2 rounded-theme border border-bad/40 bg-badbg px-2 py-1.5">
            <span className={cn('min-w-0 truncate text-bad', chromeText.xs)}>
              Clear the timeline? This can&rsquo;t be undone.
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  clearTimeline({ keepClock: true }, runtime);
                  setConfirmingClear(false);
                }}
                className={cn(
                  'rounded-theme bg-bad px-2 py-0.5 font-medium text-bad-foreground',
                  chromeText.xs,
                )}
              >
                Clear
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => setConfirmingClear(false)}
                className={cn(
                  'rounded-theme px-2 py-0.5 text-muted-foreground hover:text-ink',
                  chromeText.xs,
                )}
              >
                Cancel
              </button>
            </span>
          </div>
        ) : recorderBusy ? (
          // A take in flight is anchored to this clock (its beat offset was
          // measured against the current start); clearing would re-anchor it.
          <Tooltip label="Stop the recording first — the take is anchored to this timeline">
            <span className="inline-flex self-start">
              <button
                tabIndex={-1}
                type="button"
                disabled
                aria-disabled="true"
                className={cn(
                  'rounded-theme border border-border px-2 py-1 text-muted-foreground opacity-50',
                  chromeText.xs,
                )}
              >
                Clear
              </button>
            </span>
          </Tooltip>
        ) : (
          <button
            tabIndex={0}
            type="button"
            onClick={() => setConfirmingClear(true)}
            className={cn(
              'self-start rounded-theme border border-border px-2 py-1 text-muted-foreground hover:bg-secondary hover:text-ink',
              chromeText.xs,
            )}
          >
            Clear
          </button>
        )
      ) : null}
    </div>
  );
}
