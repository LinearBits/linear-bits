import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useCanvasFrame } from '@/lib/canvas/canvasContext';
import { useCanvasCollabOptional } from '../canvasCollabContext';
import {
  applyRemotePlayback,
  buildPlaybackState,
  shouldMirrorPlayback,
  shouldPublishPlayback,
} from '../protocol/collabPlayback';

/**
 * Floor between playback publishes while the animation runs (≤5/s, trailing).
 * Each publish is a whole session state frame: one per playback frame at 4x
 * overran the hub's state limiter, which then dropped frames — a lock or end
 * toggled during playback among them.
 */
const PLAYBACK_PUBLISH_MS = 200;

const noPlaybackSubscription = () => () => undefined;

/** Classroom follow: host scrubber position → guest frame sync on viz panels. */
export function useCanvasFrameFollow(nodeId: string, enabled = true): void {
  const { player } = useCanvasFrame();
  const collab = useCanvasCollabOptional();
  const isHost = collab?.isHost ?? false;
  const isCollaborating = collab?.isCollaborating ?? false;
  const runtime = collab?.session?.interviewRuntime;
  const hostFrameFollow = enabled && runtime?.hostFrameFollow === true;
  const { index, isPlaying, goTo } = player;
  const lastPublishAt = useRef(Number.NEGATIVE_INFINITY);
  const publishedPlaying = useRef<boolean | null>(null);
  // Read through a ref: the collab value changes with every session change,
  // and an effect keyed on it re-ran each panel's publish whenever any other
  // panel published — two visualizers then took the playback from each other
  // in an endless loop of state frames.
  const patchRef = useRef(collab?.patchInterviewRuntime);
  patchRef.current = collab?.patchInterviewRuntime;
  const publishing =
    enabled &&
    !!collab?.patchInterviewRuntime &&
    shouldPublishPlayback(hostFrameFollow, isHost, isCollaborating);

  // The host's position lives outside `session` (see useSessionState), so a
  // scrubber step re-renders only the panels that follow it.
  const getPlayback = collab?.getPlayback;
  const playback = useSyncExternalStore(
    collab?.subscribePlayback ?? noPlaybackSubscription,
    () => (getPlayback ? getPlayback() : runtime?.playback),
    () => (getPlayback ? getPlayback() : runtime?.playback),
  );

  // Publishes when this panel's own player moves (or publishing starts), never
  // because another panel's publish changed the session.
  useEffect(() => {
    if (!publishing) {
      publishedPlaying.current = null;
      return;
    }
    const publish = () => {
      lastPublishAt.current = Date.now();
      publishedPlaying.current = isPlaying;
      patchRef.current?.((r) => {
        const p = r.playback;
        if (p?.nodeId === nodeId && p.index === index && p.playing === isPlaying) return r;
        return { ...r, playback: buildPlaybackState(nodeId, index, isPlaying) };
      });
    };
    // Play, pause and a scrub go out at once; only frames the running
    // animation advances wait for the floor, and the newest one is sent.
    const wait = PLAYBACK_PUBLISH_MS - (Date.now() - lastPublishAt.current);
    if (!isPlaying || publishedPlaying.current !== isPlaying || wait <= 0) {
      publish();
      return;
    }
    const timer = setTimeout(publish, wait);
    return () => clearTimeout(timer);
  }, [publishing, nodeId, index, isPlaying]);

  useEffect(() => {
    if (!enabled || !shouldMirrorPlayback(hostFrameFollow, isHost, isCollaborating)) return;
    const next = applyRemotePlayback(index, playback, nodeId);
    if (next != null) goTo(next);
  }, [enabled, hostFrameFollow, isHost, isCollaborating, nodeId, index, playback, goTo]);
}
