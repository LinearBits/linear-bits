/**
 * The orbit for one entity, plus the writes a signed-in learner can make.
 *
 * Reads go through the shared cache (orbitStore) so the badge and the panel
 * agree. Writes are optimistic on the viewer's own electron and comment —
 * the server's answer then replaces the guess — and every write first asks
 * for a real account: a guest tapping a shell gets the sign-in sheet, never
 * a silent no-op and never a Guest-XXXX electron.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { OrbitEntityType, OrbitReaction } from '@/lib/orbit/reactions';
import {
  clearOrbitReaction,
  deleteOrbitComment,
  editOrbitComment,
  listOrbitComments,
  postOrbitComment,
  setOrbitReaction,
  type OrbitComment,
  type OrbitElectron,
  type OrbitLevel,
  type OrbitSnapshot,
} from '@/platform';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import { loadOrbit, orbitEntry, patchOrbit, useOrbitEntry, type OrbitEntry } from './orbitStore';
import { orbitCopy } from './orbitCopy';

type OrbitBusy = 'reaction' | 'comment' | 'more' | null;

export interface UseOrbitResult {
  readonly entry: OrbitEntry;
  readonly snapshot: OrbitSnapshot | null;
  readonly loading: boolean;
  /** A real account, not a guest profile. */
  readonly signedIn: boolean;
  readonly viewerId: string | null;
  readonly busy: OrbitBusy;
  readonly writeError: string | null;
  /** Pick a shell; picking the current one again leaves the orbit. */
  readonly react: (reaction: OrbitReaction) => Promise<void>;
  /** Resolves to the new comment's id, or null when nothing was posted. */
  readonly postComment: (body: string, reaction?: OrbitReaction | null) => Promise<string | null>;
  readonly editComment: (id: string, body: string) => Promise<boolean>;
  readonly deleteComment: (id: string) => Promise<boolean>;
  readonly loadMore: () => Promise<void>;
  readonly reload: () => void;
  readonly dismissError: () => void;
}

function withLevels(snapshot: OrbitSnapshot, levels: OrbitLevel[], mine: OrbitReaction | null) {
  return { ...snapshot, levels: levels.length ? levels : snapshot.levels, mine };
}

/** Recount the shells from a change to one person's reaction. */
function shiftLevels(
  levels: OrbitLevel[],
  from: OrbitReaction | null,
  to: OrbitReaction | null,
): OrbitLevel[] {
  return levels.map((level) => {
    let count = level.count;
    if (from === level.reaction) count -= 1;
    if (to === level.reaction) count += 1;
    return { ...level, count: Math.max(0, count) };
  });
}

function sameLevels(a: readonly OrbitLevel[], b: readonly OrbitLevel[]): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (level, index) => level.reaction === b[index]?.reaction && level.count === b[index]?.count,
  );
}

function withOwnElectron(
  snapshot: OrbitSnapshot,
  viewer: { id: string; name: string; seed: string },
  reaction: OrbitReaction | null,
): OrbitSnapshot {
  const others = snapshot.electrons.filter((electron) => electron.profileId !== viewer.id);
  if (!reaction) return { ...snapshot, electrons: others };
  const previous = snapshot.electrons.find((electron) => electron.profileId === viewer.id);
  const own: OrbitElectron = {
    profileId: viewer.id,
    displayName: viewer.name,
    avatarSeed: viewer.seed,
    reaction,
    reactedAt: new Date().toISOString(),
    commentId: previous?.commentId ?? null,
    excerpt: previous?.excerpt ?? null,
  };
  return { ...snapshot, electrons: [own, ...others] };
}

export function useOrbit(entityType: OrbitEntityType, entityId: string): UseOrbitResult {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const authReady = auth?.loading !== true;
  const signedIn = Boolean(auth?.userId) && auth?.isAnonymous === false;
  const viewerId = signedIn ? (auth?.userId ?? null) : null;
  const audience = auth?.identityEpoch ?? 0;
  const entry = useOrbitEntry(entityType, entityId);
  const [busy, setBusyState] = useState<OrbitBusy>(null);
  // State alone cannot guard: two taps land before the re-render, and the
  // account check awaits before `busy` was ever set.
  const busyRef = useRef<OrbitBusy>(null);
  const setBusy = useCallback((next: OrbitBusy) => {
    busyRef.current = next;
    setBusyState(next);
  }, []);
  const [writeError, setWriteError] = useState<string | null>(null);
  const scopeSig = `${entityType}\0${entityId}\0${audience}`;
  const scopeSigRef = useRef(scopeSig);
  scopeSigRef.current = scopeSig;

  useEffect(() => {
    if (!authReady) return;
    void loadOrbit(runtime, entityType, entityId, { audience });
  }, [runtime, authReady, entityType, entityId, audience]);

  // A write error or busy lock describes one entity/viewer's orbit; a host that
  // re-points the hook at another problem or signs out must not keep it locked.
  useEffect(() => {
    setWriteError(null);
    setBusy(null);
  }, [entityType, entityId, audience, setBusy]);

  const viewer = useMemo(
    () =>
      viewerId
        ? {
            id: viewerId,
            name: auth?.profile?.display_name ?? '',
            seed: auth?.profile?.avatar_seed ?? '',
          }
        : null,
    [viewerId, auth?.profile?.display_name, auth?.profile?.avatar_seed],
  );

  const reload = useCallback(() => {
    void loadOrbit(runtime, entityType, entityId, { audience, force: true });
  }, [runtime, entityType, entityId, audience]);

  /** Resolve a real account or open the sign-in sheet. */
  const ensureAccount = useCallback(async (): Promise<boolean> => {
    if (!auth) return false;
    const accountId = await auth.ensureSignedInAccount().catch(() => null);
    if (accountId) return true;
    openAuthDialog({ tab: 'signup', source: 'orbit' });
    return false;
  }, [auth]);

  const failed = useCallback((status: number, fallback: string) => {
    if (status === 401) {
      openAuthDialog({ tab: 'signup', source: 'orbit' });
      setWriteError(orbitCopy.needsAccount);
    } else if (status === 429) {
      setWriteError(orbitCopy.tooFast);
    } else if (status === 503) {
      setWriteError(orbitCopy.paused);
    } else {
      setWriteError(fallback);
    }
  }, []);

  const react = useCallback(
    async (reaction: OrbitReaction) => {
      if (busyRef.current) return;
      const startSig = scopeSigRef.current;
      setBusy('reaction');
      if (!(await ensureAccount()) || !viewer) {
        if (scopeSigRef.current === startSig) setBusy(null);
        return;
      }
      if (scopeSigRef.current !== startSig) return;
      const current = entry.snapshot?.mine ?? null;
      const next: OrbitReaction | null = current === reaction ? null : reaction;
      setWriteError(null);
      patchOrbit(
        runtime,
        entityType,
        entityId,
        (snapshot) =>
          withOwnElectron(
            { ...snapshot, levels: shiftLevels(snapshot.levels, current, next), mine: next },
            viewer,
            next,
          ),
        { audience },
      );
      const result = next
        ? await setOrbitReaction(entityType, entityId, next)
        : await clearOrbitReaction(entityType, entityId);
      // The host may have moved to another entity meanwhile. The optimistic
      // patch still sits in this entity's cache, so settle it there (the patch
      // below is audience-guarded); only the UI state belongs to the new scope.
      const moved = scopeSigRef.current !== startSig;
      if (!moved) setBusy(null);
      if (result.ok && result.data) {
        const { levels, mine } = result.data;
        // The optimistic patch already drew this state in the common case; a
        // second identical patch re-ran the atom layout and re-rendered every
        // electron slot for nothing.
        patchOrbit(
          runtime,
          entityType,
          entityId,
          (snapshot) =>
            snapshot.mine === mine && sameLevels(snapshot.levels, levels)
              ? snapshot
              : withOwnElectron(withLevels(snapshot, levels, mine), viewer, mine),
          { audience },
        );
        return;
      }
      if (moved) {
        if (orbitEntry(runtime, entityType, entityId).audience === audience) reload();
        return;
      }
      failed(result.ok ? 0 : result.status, orbitCopy.reactionFailed);
      reload();
    },
    [
      runtime,
      setBusy,
      ensureAccount,
      viewer,
      entry.snapshot?.mine,
      entityType,
      entityId,
      audience,
      failed,
      reload,
    ],
  );

  const postComment = useCallback(
    async (body: string, reaction?: OrbitReaction | null): Promise<string | null> => {
      if (busyRef.current) return null;
      const startSig = scopeSigRef.current;
      setBusy('comment');
      if (!(await ensureAccount()) || !viewer) {
        if (scopeSigRef.current === startSig) setBusy(null);
        return null;
      }
      if (scopeSigRef.current !== startSig) return null;
      setWriteError(null);
      const result = await postOrbitComment(entityType, entityId, { body, reaction });
      // The host may have moved to another entity meanwhile. A comment the
      // server took still belongs in THIS entity's cache (the patch below is
      // audience-guarded), or coming back within the freshness window showed
      // the thread without it; only the UI state belongs to the new scope.
      const moved = scopeSigRef.current !== startSig;
      if (!moved) setBusy(null);
      if (!result.ok || !result.data) {
        if (!moved) failed(result.ok ? 0 : result.status, orbitCopy.commentFailed);
        return null;
      }
      const { comment, levels, mine } = result.data;
      patchOrbit(
        runtime,
        entityType,
        entityId,
        (snapshot) => {
          const next = withOwnElectron(withLevels(snapshot, levels, mine), viewer, mine);
          const known = next.comments.some((row) => row.id === comment.id);
          return {
            ...next,
            comments: [comment, ...next.comments.filter((row) => row.id !== comment.id)],
            commentCount: known ? next.commentCount : next.commentCount + 1,
            electrons: next.electrons.map((electron) =>
              electron.profileId === viewer.id
                ? { ...electron, commentId: comment.id, excerpt: comment.body.slice(0, 120) }
                : electron,
            ),
          };
        },
        { audience },
      );
      return moved ? null : comment.id;
    },
    [runtime, setBusy, ensureAccount, viewer, entityType, entityId, audience, failed],
  );

  const editComment = useCallback(
    async (id: string, body: string) => {
      if (busyRef.current) return false;
      const startSig = scopeSigRef.current;
      setBusy('comment');
      if (!(await ensureAccount())) {
        if (scopeSigRef.current === startSig) setBusy(null);
        return false;
      }
      if (scopeSigRef.current !== startSig) return false;
      setWriteError(null);
      const result = await editOrbitComment(id, body);
      // Settled on the entity it was made on even if the host moved on.
      const moved = scopeSigRef.current !== startSig;
      if (!moved) setBusy(null);
      if (!result.ok || !result.data) {
        if (!moved) failed(result.ok ? 0 : result.status, orbitCopy.commentFailed);
        return false;
      }
      const edited = result.data.comment;
      patchOrbit(
        runtime,
        entityType,
        entityId,
        (snapshot) => ({
          ...snapshot,
          comments: snapshot.comments.map((row) =>
            row.id === id ? { ...edited, mine: true } : row,
          ),
          electrons: snapshot.electrons.map((electron) =>
            electron.commentId === id
              ? { ...electron, excerpt: edited.body.slice(0, 120) }
              : electron,
          ),
        }),
        { audience },
      );
      return !moved;
    },
    [runtime, setBusy, ensureAccount, entityType, entityId, audience, failed],
  );

  const deleteComment = useCallback(
    async (id: string) => {
      if (busyRef.current) return false;
      const startSig = scopeSigRef.current;
      setBusy('comment');
      if (!(await ensureAccount())) {
        if (scopeSigRef.current === startSig) setBusy(null);
        return false;
      }
      if (scopeSigRef.current !== startSig) return false;
      setWriteError(null);
      const result = await deleteOrbitComment(id);
      // Settled on the entity it was made on even if the host moved on.
      const moved = scopeSigRef.current !== startSig;
      if (!moved) setBusy(null);
      if (!result.ok) {
        if (!moved) failed(result.status, orbitCopy.commentFailed);
        return false;
      }
      patchOrbit(
        runtime,
        entityType,
        entityId,
        (snapshot) => ({
          ...snapshot,
          comments: snapshot.comments.filter((row) => row.id !== id),
          commentCount: Math.max(0, snapshot.commentCount - 1),
          electrons: snapshot.electrons.map((electron) =>
            electron.commentId === id ? { ...electron, commentId: null, excerpt: null } : electron,
          ),
        }),
        { audience },
      );
      return !moved;
    },
    [runtime, setBusy, ensureAccount, entityType, entityId, audience, failed],
  );

  const loadMore = useCallback(async () => {
    const snapshot = entry.snapshot;
    if (busyRef.current || !snapshot?.nextBefore || !snapshot.nextBeforeId) return;
    const startSig = scopeSigRef.current;
    setBusy('more');
    const result = await listOrbitComments(entityType, entityId, {
      before: snapshot.nextBefore,
      beforeId: snapshot.nextBeforeId,
    });
    if (scopeSigRef.current !== startSig) return;
    setBusy(null);
    if (!result.ok || !result.data) {
      failed(result.ok ? 0 : result.status, orbitCopy.loadMoreFailed);
      return;
    }
    const page = result.data;
    patchOrbit(
      runtime,
      entityType,
      entityId,
      (current) => {
        const seen = new Set(current.comments.map((row) => row.id));
        const appended: OrbitComment[] = page.comments.filter((row) => !seen.has(row.id));
        return {
          ...current,
          comments: [...current.comments, ...appended],
          nextBefore: page.nextBefore,
          nextBeforeId: page.nextBeforeId,
        };
      },
      { audience },
    );
  }, [runtime, setBusy, entry.snapshot, entityType, entityId, audience, failed]);

  const dismissError = useCallback(() => setWriteError(null), []);

  return {
    entry,
    snapshot: entry.snapshot,
    loading: entry.status === 'loading' && entry.snapshot === null,
    signedIn,
    viewerId,
    busy,
    writeError,
    react,
    postComment,
    editComment,
    deleteComment,
    loadMore,
    reload,
    dismissError,
  };
}
