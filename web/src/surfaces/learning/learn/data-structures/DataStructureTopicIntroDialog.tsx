import './DataStructureTopicIntroDialog.css';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { PauseIcon, PlayIcon } from 'lucide-react';
import { ContentMark } from '@/components/shared/ContentMark';
import { useMemoryRoomZoom } from '@/lib/memory/useMemoryRoomZoom';
import { MemoryRoomDialogShell } from '@/surfaces/learning/learn/memory-room/MemoryRoomDialogShell';
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { dataStructureTopicMedia } from './dataStructureTopicMedia';
import { REOPEN_DATA_STRUCTURE_TOPIC_INTRO_EVENT } from './dataStructureTopicIntroRequest';

export { requestDataStructureTopicIntro } from './dataStructureTopicIntroRequest';

export const DATA_STRUCTURE_TOPIC_HIDE_DURATION_MS = 24 * 60 * 60 * 1000;

function isTopicHidden(courseId: string, now: number): boolean {
  const value = readStorageText(STORAGE_KEYS.DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL(courseId));
  if (!value) return false;
  const hiddenUntil = Number(value);
  return Number.isFinite(hiddenUntil) && hiddenUntil > now;
}

export function DataStructureTopicIntroDialog({
  courseId,
  label,
  now = Date.now,
  suppressed = false,
}: Readonly<{ courseId: string; label: string; now?: () => number; suppressed?: boolean }>) {
  const media = useMemo(() => dataStructureTopicMedia(courseId, label), [courseId, label]);
  const [open, setOpen] = useState(false);
  // Still-first, matching the problem memory room: the painting is what the
  // learner is meant to look at; the video is opt-in.
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [slowMotion, setSlowMotion] = useState(false);
  const videoPlayGenRef = useRef(0);
  const suppressedCourseRef = useRef<string | null>(null);
  if (suppressed) suppressedCourseRef.current = courseId;
  else if (suppressedCourseRef.current !== courseId) suppressedCourseRef.current = null;
  const zoom = useMemoryRoomZoom(panelRef);
  const reduceMotion = useReducedMotion();
  const canPlayVideo = Boolean(media?.videoUrl) && !reduceMotion && !videoFailed;
  const playVideo = canPlayVideo && playing;
  const canRetry = !playVideo && (imageFailed || (videoFailed && !reduceMotion));

  const retryMedia = useCallback(() => {
    setSlowMotion(false);
    setPlaying(false);
    setPosition(0);
    setDuration(0);
    setImageFailed(false);
    setVideoFailed(false);
  }, []);

  // The media-only card carries no "hide it today" checkbox, so the dismissal
  // gesture itself is the preference: closing it deliberately (close button or
  // Escape) snoozes this topic for a day, while an incidental click elsewhere on
  // the page only puts the card away for now. Without this the card would reopen
  // on every single topic pick with no way to stop it.
  const dismiss = useCallback(
    (snooze: boolean) => {
      if (snooze) {
        writeStorageText(
          STORAGE_KEYS.DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL(courseId),
          String(now() + DATA_STRUCTURE_TOPIC_HIDE_DURATION_MS),
        );
      }
      setOpen(false);
    },
    [courseId, now],
  );
  const close = useCallback(() => dismiss(true), [dismiss]);

  // The corner card is non-modal — its scrim is pointer-events: none and the
  // page behind stays interactive — so it must not trap Tab, steal focus on
  // auto-open, or announce aria-modal. Escape still dismisses it unless a real
  // modal currently owns the key.
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      // A menu, popover or search box that already used this Escape owns it.
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (
        document.activeElement instanceof Element &&
        document.activeElement.closest('[aria-modal="true"]')
      ) {
        return;
      }
      event.preventDefault();
      close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel || !media) return;
    panel.dataset.courseId = courseId;
    panel.dataset.sceneId = media.sceneId;
    panel.dataset.hasVideo = media.videoUrl ? 'true' : 'false';
  }, [courseId, media, open]);

  useEffect(() => {
    retryMedia();
    setOpen(
      Boolean(media) &&
        !suppressed &&
        suppressedCourseRef.current !== courseId &&
        !isTopicHidden(courseId, now()),
    );
  }, [courseId, media, now, retryMedia, suppressed]);

  useEffect(() => {
    if (suppressed) setOpen(false);
  }, [suppressed]);

  useEffect(() => {
    if (reduceMotion) {
      setSlowMotion(false);
      setPlaying(false);
      setPosition(0);
      setDuration(0);
    }
  }, [reduceMotion]);

  // Re-clicking Arrays while Arrays is already selected never changes
  // `courseId`, so the effect above stays quiet. The sidebar fires this event
  // for that same-topic pick; treat it as an explicit ask to see the room again,
  // which also clears any snooze left by an earlier dismissal.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onReopen = (event: Event) => {
      const detail = (event as CustomEvent<{ courseId?: string }>).detail;
      if (detail?.courseId !== courseId) return;
      if (!media || suppressed) return;
      // A visible room is already satisfying the request. Leaving its local
      // media state alone keeps a playing video playing when the learner
      // re-clicks the current topic.
      if (open && !canRetry) return;
      suppressedCourseRef.current = null;
      removeStorageValue(STORAGE_KEYS.DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL(courseId));
      retryMedia();
      setOpen(true);
    };
    window.addEventListener(REOPEN_DATA_STRUCTURE_TOPIC_INTRO_EVENT, onReopen);
    return () => window.removeEventListener(REOPEN_DATA_STRUCTURE_TOPIC_INTRO_EVENT, onReopen);
  }, [canRetry, courseId, media, open, retryMedia, suppressed]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      // Topic pickers reopen (or remount) this dialog on the same gesture —
      // dismissing here would flash closed before the reopen lands.
      if (
        event.target instanceof Element &&
        event.target.closest(
          '[data-sidebar-destination], [data-ds-topic-intro-pick], nav[aria-label="Catalog"]',
        )
      ) {
        return;
      }
      const panel = panelRef.current;
      if (!panel || panel.contains(event.target)) return;
      dismiss(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, dismiss]);

  // Browsers can ignore the muted autoplay attribute until the element is in
  // the tree; nudge play() once the room opens.
  useEffect(() => {
    if (!open || !playVideo) return;
    const video = videoRef.current;
    if (!video) return;
    const gen = ++videoPlayGenRef.current;
    video.muted = true;
    void video.play().catch(() => {
      if (videoPlayGenRef.current === gen) {
        setPlaying(false);
        setDuration(0);
      }
    });
    return () => {
      videoPlayGenRef.current += 1;
    };
  }, [open, playVideo, media?.videoUrl]);

  if (suppressed || !open || !media || typeof document === 'undefined') return null;

  const mediaLabel = `${media.characterName} in the ${media.label} memory room`;

  return (
    <MemoryRoomDialogShell
      open={open}
      onClose={close}
      variant="corner"
      mode="notice"
      className="data-structure-topic-intro"
      scrimClassName="data-structure-topic-intro__scrim"
      scrimTestId="data-structure-topic-intro-scrim"
      panelRef={panelRef}
      panelProps={{
        style: zoom.style,
        onPointerEnter: zoom.onPointerEnter,
        onPointerLeave: zoom.onPointerLeave,
        onFocus: zoom.onFocus,
        onBlur: zoom.onBlur,
      }}
      dismissOnScrim={false}
      labelledBy={titleId}
      describedBy={descriptionId}
      closeLabel={`Close ${media.characterName} memory room`}
      header={
        <div className="data-structure-topic-intro__identity">
          <p className="data-structure-topic-intro__eyebrow">{media.label} memory room</p>
          <h2 id={titleId}>
            {media.characterName}
            <span className="sr-only"> memory room preview</span>
          </h2>
        </div>
      }
    >
      <>
        <p className="sr-only" id={descriptionId}>
          Visual memory room for {media.label}, featuring {media.characterName}.
        </p>

        <div className="data-structure-topic-intro__media">
          {canPlayVideo ? (
            <button
              tabIndex={0}
              type="button"
              className="data-structure-topic-intro__media-toggle"
              aria-label={playing ? `Pause ${mediaLabel}` : `Play ${mediaLabel}`}
              aria-pressed={playing}
              onClick={() => {
                if (playing && videoRef.current) {
                  videoRef.current.pause();
                  setPosition(videoRef.current.currentTime);
                }
                setPlaying(!playing);
              }}
            >
              {playVideo || duration > 0 ? (
                <video
                  ref={videoRef}
                  style={{ display: playVideo ? undefined : 'none' }}
                  className="data-structure-topic-intro__media-video"
                  src={media.videoUrl!}
                  poster={media.imageUrl}
                  muted
                  autoPlay={playVideo}
                  loop
                  playsInline
                  preload={playVideo ? 'auto' : 'metadata'}
                  aria-hidden
                  onLoadedMetadata={(event) => {
                    const video = event.currentTarget;
                    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
                    setDuration(video.duration);
                  }}
                  onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
                  onError={() => {
                    setVideoFailed(true);
                    setPlaying(false);
                  }}
                />
              ) : null}
              {playVideo ? null : imageFailed ? (
                <p className="data-structure-topic-intro__media-fallback" aria-hidden>
                  {media.characterName}
                </p>
              ) : (
                <img src={media.imageUrl} alt="" aria-hidden onError={() => setImageFailed(true)} />
              )}
              {imageFailed ? null : <ContentMark />}
              <span
                className="data-structure-topic-intro__media-hint"
                data-state={playing ? 'playing' : 'idle'}
                aria-hidden
              >
                {playing ? <PauseIcon /> : <PlayIcon />}
              </span>
            </button>
          ) : imageFailed ? (
            <p
              className="data-structure-topic-intro__media-fallback"
              role="img"
              aria-label={mediaLabel}
            >
              {media.characterName}
            </p>
          ) : (
            <img src={media.imageUrl} alt={mediaLabel} onError={() => setImageFailed(true)} />
          )}
          {canPlayVideo || imageFailed ? null : <ContentMark />}
          {canPlayVideo && duration > 0 ? (
            <div className="absolute inset-x-2 bottom-2 z-10 flex items-center gap-2 rounded-lg bg-panel px-3 py-1 text-xs text-ink">
              <button
                tabIndex={0}
                type="button"
                className="shrink-0 font-medium text-accent"
                onClick={() => {
                  if (videoRef.current) videoRef.current.currentTime = 0;
                  setPosition(0);
                }}
              >
                Restart
              </button>
              <button
                tabIndex={0}
                type="button"
                aria-pressed={slowMotion}
                className="shrink-0 font-medium text-ink aria-pressed:text-accent"
                onClick={() => {
                  if (videoRef.current) videoRef.current.playbackRate = slowMotion ? 1 : 0.75;
                  setSlowMotion(!slowMotion);
                }}
              >
                0.75×
              </button>
              <progress
                className="min-w-0 flex-1 accent-[var(--accent)]"
                aria-label="Preview position"
                max={duration}
                value={position}
              />
              <span className="tabular-nums">
                {Math.floor(position)} / {Math.ceil(duration)}s
              </span>
            </div>
          ) : null}
          {canRetry ? (
            <button
              tabIndex={0}
              type="button"
              className="data-structure-topic-intro__retry"
              onClick={retryMedia}
            >
              Retry preview
            </button>
          ) : null}
        </div>
      </>
    </MemoryRoomDialogShell>
  );
}
