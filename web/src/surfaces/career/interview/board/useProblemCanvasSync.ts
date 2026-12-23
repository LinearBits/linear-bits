/**
 * Signed-in learners merge their account copy into the browser canvas before
 * syncing edits. `ready` keeps the initial layout from replacing a saved copy
 * while it loads.
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as Y from 'yjs';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { LIVE_QUERY } from '@/platform/api/query/liveQuery';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { getPlatformFetchAudience } from '@/platform/api/platformClient';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { ideaBoardMaps } from './ideaBoardDocument';
import { fetchProblemCanvas, saveProblemCanvas } from './problemCanvasApi';
import {
  PROBLEM_CANVAS_REMOTE_ORIGIN,
  encodeProblemCanvas,
  markProblemCanvasSent,
  mergeProblemCanvas,
  problemCanvasState,
  problemCanvasUnsent,
  retainProblemCanvasDoc,
} from './problemCanvasDoc';
import { base64ToUint8Array } from './localIdeaBoardDoc';

const SAVE_DELAY_MS = 1500;
/** Edits that never pause still save at least this often. */
const SAVE_MAX_WAIT_MS = 30_000;
const RETRY_DELAY_MS = 15_000;
/** Saves in a row that lost to a newer copy before backing off. */
const MAX_CONFLICTS = 4;
/** Back on the tab after this long: read the account copy again (another device may have saved). */
const REFRESH_AFTER_MS = 30_000;

type ProblemCanvasSaveStatus =
  /** Saved in this browser while signed out or when account sync is unavailable. */
  | 'device'
  | 'loading'
  | 'saving'
  | 'saved'
  /** The account save failed; the canvas is safe here and the save retries. */
  | 'retrying'
  | 'too-large'
  /** The account holds as many study canvases as it may (409); this one stays here. */
  | 'account-full';

export interface ProblemCanvasSync {
  status: ProblemCanvasSaveStatus;
  /** The account copy has been read (or there is none to read). */
  ready: boolean;
  signIn: (() => void) | null;
}

function sameVector(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function useProblemCanvasSync(
  itemId: string | null,
  doc: Y.Doc | null,
  /** Off in a live room: the room's board is on screen and the host mirrors it back. */
  enabled = true,
): ProblemCanvasSync {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const access = usePersonalizationAccess();
  const signedIn =
    !!auth && auth.isAnonymous === false && (Boolean(auth.userId) || Boolean(auth.profile?.id));
  const settled = !access.pending;
  const eligible =
    enabled &&
    !!itemId &&
    !!doc &&
    settled &&
    signedIn &&
    !access.accountBlocked &&
    access.savesToAccount;
  const offerSignIn =
    enabled &&
    !!itemId &&
    !!doc &&
    settled &&
    !!auth?.configured &&
    !access.accountBlocked &&
    !signedIn;
  const [status, setStatus] = useState<ProblemCanvasSaveStatus>('loading');
  const [ready, setReady] = useState(false);
  const syncGenRef = useRef(0);

  // The screen showing the canvas holds it open (a live room's mirror included).
  useEffect(() => (doc ? retainProblemCanvasDoc(doc, runtime) : undefined), [doc, runtime]);

  const initialQuery = useQuery(
    {
      queryKey: ['account', 'problem-canvas', itemId],
      enabled: Boolean(eligible && itemId && doc),
      ...LIVE_QUERY,
      queryFn: () => fetchProblemCanvas(itemId!),
    },
    runtime.queryClient,
  );

  useEffect(() => {
    if (!eligible || !itemId || !doc) {
      setStatus(settled ? 'device' : 'loading');
      setReady(settled);
      return;
    }
    if (initialQuery.isFetching || (!initialQuery.isSuccess && !initialQuery.isError)) {
      setReady(false);
      setStatus('loading');
      return;
    }
    const gen = ++syncGenRef.current;
    const isStale = () => syncGenRef.current !== gen;
    let inFlight = false;
    let dirty = false;
    let refused = false;
    let conflicts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // When the save now waiting was first asked for (the debounce's max wait).
    let pendingSince: number | undefined;
    // The account this effect saves for: a save never goes out under another one's session.
    const audience = getPlatformFetchAudience();
    // The account copy this browser last saw: its time stamp (a save only lands
    // on top of it), null when there is none, undefined until it has been read.
    let base: string | null | undefined;
    // The reset already reported to the account (it stamps resetAt there).
    let sentResetAt: number | null = null;

    const save = (keepalive = false) => {
      const resetAt = problemCanvasState(doc).resetAt;
      const reset = resetAt !== null && resetAt !== sentResetAt;
      return {
        reset,
        resetAt,
        request: saveProblemCanvas(itemId, encodeProblemCanvas(doc), {
          reset,
          baseUpdatedAt: base ?? null,
          keepalive,
        }),
      };
    };

    /** Another tab or device saved first: fold its copy in, then save the union. */
    const catchUp = async () => {
      const latest = await fetchProblemCanvas(itemId);
      if (isStale()) return;
      if (latest.ok && latest.data) {
        mergeProblemCanvas(doc, latest.data.update);
        base = latest.data.updatedAt;
      } else if (latest.status === 404) {
        base = null;
      }
      conflicts += 1;
      if (conflicts > MAX_CONFLICTS) {
        setStatus('retrying');
        schedule(RETRY_DELAY_MS);
        return;
      }
      schedule(0);
    };

    const push = async (keepalive = false) => {
      if (refused || isStale()) return;
      if (inFlight) {
        dirty = true;
        return;
      }
      inFlight = true;
      dirty = false;
      setStatus('saving');
      const { reset, resetAt, request } = save(keepalive);
      const result = await request;
      inFlight = false;
      if (isStale()) return;
      if (result.ok) {
        conflicts = 0;
        base = result.data?.updatedAt ?? base;
        if (reset && result.data?.resetAt !== null) sentResetAt = resetAt;
        setStatus('saved');
        if (dirty) schedule();
        else markProblemCanvasSent(doc, runtime);
        return;
      }
      if (result.status === 412) {
        void catchUp();
        return;
      }
      if (result.status === 409) {
        refused = true;
        setStatus('account-full');
        return;
      }
      // Account authorization failed, the server lacks study canvases (404/405),
      // a malformed or refused write (400): the canvas stays in this browser.
      if ([400, 401, 402, 403, 404, 405].includes(result.status)) {
        refused = true;
        setStatus('device');
        return;
      }
      if (result.status === 413) {
        refused = true;
        setStatus('too-large');
        return;
      }
      setStatus('retrying');
      schedule(RETRY_DELAY_MS);
    };
    const schedule = (delay = SAVE_DELAY_MS) => {
      clearTimeout(timer);
      const now = Date.now();
      pendingSince ??= now;
      timer = setTimeout(
        () => {
          timer = undefined;
          pendingSince = undefined;
          void push();
        },
        Math.max(0, Math.min(delay, pendingSince + SAVE_MAX_WAIT_MS - now)),
      );
    };
    /** The tab is going away: keepalive lets the save outlive it. */
    const flushNow = () => {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      pendingSince = undefined;
      void push(true);
    };
    const onUpdate = (_update: Uint8Array, origin: unknown) => {
      // The account copy, or another tab's save merged in here: that tab saves it.
      if (origin === PROBLEM_CANVAS_REMOTE_ORIGIN) return;
      schedule();
    };
    let readAt = Date.now();
    /** Fold in what another device saved while this tab was away. */
    const refresh = async () => {
      if (refused || inFlight || Date.now() - readAt < REFRESH_AFTER_MS) return;
      readAt = Date.now();
      const latest = await fetchProblemCanvas(itemId);
      if (isStale() || !latest.ok || !latest.data) return;
      if (latest.data.updatedAt === base) return;
      mergeProblemCanvas(doc, latest.data.update);
      base = latest.data.updatedAt;
      // This tab's own pending edits go up on top of the newer copy.
      if (timer !== undefined || problemCanvasUnsent(doc, runtime)) schedule(0);
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flushNow();
      else void refresh();
    };
    // Back online: what is owed goes now, not after the retry back-off.
    const onOnline = () => {
      if (refused || inFlight) return;
      if (timer !== undefined || problemCanvasUnsent(doc, runtime)) schedule(0);
    };
    doc.on('update', onUpdate);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('online', onOnline);

    const result = initialQuery.data;
    if (!result || (!result.ok && result.status !== 404)) {
      if (result && (result.status === 401 || result.status === 402 || result.status === 403)) {
        refused = true;
        setStatus('device');
      } else {
        setStatus('retrying');
      }
      setReady(true);
    } else {
      base = result.ok ? (result.data?.updatedAt ?? null) : null;
      const remote = result.ok ? (result.data?.update ?? '') : '';
      // Owed edits (deletions too, which add no version) or a copy the account lacks.
      let behind = !remote || problemCanvasUnsent(doc, runtime);
      if (remote && mergeProblemCanvas(doc, remote) && !behind) {
        // This browser may hold cards the account copy lacks: send the merged canvas back.
        try {
          const serverVector = Y.encodeStateVectorFromUpdate(base64ToUint8Array(remote));
          behind = !sameVector(serverVector, Y.encodeStateVector(doc));
        } catch {
          behind = true;
        }
      }
      // The account already knows about any reset its copy carries.
      if (result.ok && result.data?.resetAt) {
        let remoteResetAt: number | null = null;
        if (remote) {
          const remoteCopy = new Y.Doc();
          if (mergeProblemCanvas(remoteCopy, remote)) {
            remoteResetAt = problemCanvasState(remoteCopy).resetAt;
          }
          remoteCopy.destroy();
        }
        const parsedResetAt = Date.parse(result.data.resetAt);
        sentResetAt = remoteResetAt ?? (Number.isFinite(parsedResetAt) ? parsedResetAt : null);
      } else {
        sentResetAt = null;
      }
      setStatus('saved');
      setReady(true);
      // Nothing to send for a canvas that has never been laid out (or a bad problem id),
      // unless an unsent reset emptied it after the account already held cards.
      const maps = ideaBoardMaps(doc);
      const localResetAt = problemCanvasState(doc).resetAt;
      const pendingReset = Boolean(localResetAt && localResetAt !== sentResetAt);
      if (pendingReset || (behind && (maps.notes.size > 0 || maps.sections.size > 0))) schedule(0);
    }

    return () => {
      syncGenRef.current += 1;
      doc.off('update', onUpdate);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('online', onOnline);
      // Leaving with a save pending: send it (only on top of the copy we saw, so
      // it never overwrites a newer one; this browser keeps it either way). Not
      // after an account switch: the new session must not take this one's canvas.
      clearTimeout(timer);
      if (timer !== undefined && !refused && !inFlight && getPlatformFetchAudience() === audience) {
        void save(true).request;
      }
    };
  }, [
    eligible,
    itemId,
    doc,
    settled,
    initialQuery.data,
    initialQuery.dataUpdatedAt,
    initialQuery.isError,
    initialQuery.isFetching,
    initialQuery.isSuccess,
    runtime,
  ]);

  return {
    status,
    ready,
    signIn: offerSignIn ? () => openAuthDialog({ tab: 'signup', source: 'study-canvas' }) : null,
  };
}
