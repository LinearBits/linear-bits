export function playbackRange(total: number, start: number | null, end: number | null) {
  return {
    start: start ?? 0,
    end: end ?? Math.max(0, total - 1),
    loop: start !== null || end !== null,
  };
}

type PlaybackRange = ReturnType<typeof playbackRange>;

export function resumeFrame(index: number, range: PlaybackRange, reversed: boolean): number {
  if (reversed) return index <= range.start || index > range.end ? range.end : index;
  return index >= range.end || index < range.start ? range.start : index;
}

export function advanceFrame(index: number, range: PlaybackRange, reversed: boolean) {
  const next = index + (reversed ? -1 : 1);
  const boundary = reversed ? range.start : range.end;
  if (range.loop && (next < range.start || next > range.end)) {
    return { index: reversed ? range.end : range.start, finished: range.start === range.end };
  }
  const frame = Math.min(range.end, Math.max(range.start, next));
  return { index: frame, finished: !range.loop && frame === boundary };
}
