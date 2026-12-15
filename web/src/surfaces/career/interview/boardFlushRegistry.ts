/**
 * Seam between the end-of-session flow and the board autosaves.
 *
 * The persistence hooks debounce board saves by seconds; ending reads the
 * stored canvas, writes the final code snapshot into it and closes the row.
 * Without this, strokes still inside the debounce window were either lost or
 * flushed after the end, replacing the canvas that held the snapshot. Each
 * writer (the whiteboard and the room board can be mounted together)
 * registers its flush here; `endInterview` awaits all of them before reading.
 */
const flushers = new Map<() => Promise<void>, string | undefined>();
const pendingCanvasSaves = new Map<string, Promise<unknown>>();

export function registerInterviewBoardFlush(
  fn: () => Promise<void>,
  sessionId?: string,
): () => void {
  flushers.set(fn, sessionId);
  return () => {
    flushers.delete(fn);
  };
}

/** Compose and save after the previous writer of this session's canvas settles. */
export function queueInterviewCanvasSave<T>(sessionId: string, save: () => Promise<T>): Promise<T> {
  const pending = pendingCanvasSaves.get(sessionId);
  const current = pending ? pending.then(save, save) : save();
  pendingCanvasSaves.set(sessionId, current);
  const clear = () => {
    if (pendingCanvasSaves.get(sessionId) === current) pendingCanvasSaves.delete(sessionId);
  };
  void current.then(clear, clear);
  return current;
}

/**
 * Resolves once every pending board save has been sent; never rejects. One
 * writer after another: both write the session's one `canvas` column, so
 * their saves must land in order (see `composeSessionCanvas`).
 */
export async function flushInterviewBoard(sessionId?: string): Promise<void> {
  for (const [fn, owner] of [...flushers]) {
    if (sessionId && owner && owner !== sessionId) continue;
    try {
      await fn();
    } catch {
      /* the hook reports its own failures */
    }
  }
  if (sessionId) {
    const pending = pendingCanvasSaves.get(sessionId);
    if (pending) await pending.catch(() => undefined);
  } else {
    await Promise.allSettled(pendingCanvasSaves.values());
  }
}

/** Sessions whose canvas this tab keeps; a tab only ever hosts a few. */
const MAX_CANVASES = 8;
/** Per session: the stored canvas last seen (`seed`) and the canvas this tab last wrote. */
const latestCanvas = new Map<string, { seed: unknown; canvas: Record<string, unknown> }>();

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * The session's `canvas` with `part` written over this tab's latest copy of
 * it. The server replaces the column whole, and two writers share it (the
 * whiteboard's scene at the top level, the room board under `ideaBoard`):
 * each writing only what it had seen dropped the other's part. `seed` is the
 * stored canvas as last loaded; a newly loaded one (the session reopened, with
 * the end's code snapshot in it) is the server's word over this tab's copy.
 */
export function composeSessionCanvas(
  sessionId: string,
  part: Record<string, unknown>,
  seed?: unknown,
): Record<string, unknown> {
  const held = latestCanvas.get(sessionId);
  let base: Record<string, unknown>;
  if (!held) base = isObject(seed) ? seed : {};
  else if (!isObject(seed) || seed === held.seed) base = held.canvas;
  else if (held.seed === undefined) base = { ...seed, ...held.canvas };
  else base = { ...held.canvas, ...seed };
  const next = { ...base, ...part };
  latestCanvas.delete(sessionId);
  latestCanvas.set(sessionId, { seed: isObject(seed) ? seed : held?.seed, canvas: next });
  while (latestCanvas.size > MAX_CANVASES) {
    const oldest = latestCanvas.keys().next().value;
    if (oldest === undefined) break;
    latestCanvas.delete(oldest);
  }
  return next;
}
