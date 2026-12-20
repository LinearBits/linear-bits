import { trimToNull } from '@/lib/utils/trimToNull';
import { safeSessionStorage } from '@/lib/persistence/safeStorage';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { STORAGE_KEYS } from '@/store/storageKeys';

export type CanvasAssetAdditionKind = 'problem' | 'scene' | 'animation' | 'article' | 'bundle';

export type PendingCanvasAddition = {
  readonly kind: CanvasAssetAdditionKind;
  readonly id: string;
  readonly position?: Readonly<{ x: number; y: number }> | null | undefined;
  readonly title?: string | undefined;
  readonly topicId?: string | undefined;
  readonly target?: 'ideas' | undefined;
};

/** Deferred browse→canvas drop: pointer position applied once the problem canvas mounts. */
export type PendingProblemDrop = {
  readonly itemId: string;
  readonly position: Readonly<{ x: number; y: number }>;
};

const STORAGE_KEY = STORAGE_KEYS.PENDING_CANVAS_ADDITION;

function readSessionStorage(): PendingCanvasAddition | null {
  const storage = safeSessionStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingCanvasAddition;
  } catch {
    return null;
  }
}

function writeSessionStorage(val: PendingCanvasAddition | null): void {
  const storage = safeSessionStorage();
  if (!storage) return;
  try {
    if (!val) {
      storage.removeItem(STORAGE_KEY);
    } else {
      storage.setItem(STORAGE_KEY, JSON.stringify(val));
    }
  } catch {
    // Ignore quota or security errors
  }
}

let pendingAddition: PendingCanvasAddition | null = null;

function normalizeId(id: string): string | null {
  return trimToNull(id);
}

function normalizePosition(position: Readonly<{ x: number; y: number }>): { x: number; y: number } {
  return {
    x: Number.isFinite(position.x) ? position.x : 0,
    y: Number.isFinite(position.y) ? position.y : 0,
  };
}

export function setPendingCanvasAddition(addition: {
  kind: CanvasAssetAdditionKind;
  id: string;
  position?: Readonly<{ x: number; y: number }> | null | undefined;
  title?: string | undefined;
  topicId?: string | undefined;
  target?: 'ideas' | undefined;
}): void {
  const normId = normalizeId(addition.id);
  if (!normId) {
    pendingAddition = null;
    writeSessionStorage(null);
    return;
  }
  pendingAddition = {
    kind: addition.kind,
    id: normId,
    position: addition.position ? normalizePosition(addition.position) : null,
    ...(addition.title ? { title: addition.title } : {}),
    ...(addition.topicId ? { topicId: addition.topicId } : {}),
    ...(addition.target ? { target: addition.target } : {}),
  };
  writeSessionStorage(pendingAddition);
  // Boards already on screen pick it up without polling.
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PENDING_CANVAS_ADDITION_EVENT));
}

/** Fired on `window` whenever a pending canvas addition is set. */
export const PENDING_CANVAS_ADDITION_EVENT = 'linear-pad:pending-canvas-addition';

export function peekPendingCanvasAddition(): PendingCanvasAddition | null {
  const current = pendingAddition ?? readSessionStorage();
  if (!current) return null;
  pendingAddition = current;
  return {
    ...current,
    ...(current.position ? { position: { ...current.position } } : {}),
  };
}

export function consumePendingCanvasAddition(): PendingCanvasAddition | null {
  const hit = peekPendingCanvasAddition();
  pendingAddition = null;
  writeSessionStorage(null);
  return hit;
}

export function clearPendingCanvasAddition(): void {
  pendingAddition = null;
  writeSessionStorage(null);
}

// Sign-out only: a guest's pinned card still carries into the account that signs in.
onAccountStateCleared(clearPendingCanvasAddition);

export function setPendingProblemDrop(
  itemId: string,
  position: Readonly<{ x: number; y: number }>,
): void {
  const id = normalizeId(itemId);
  if (!id) {
    // The stored copy goes too: a reload would otherwise bring the old drop back.
    clearPendingCanvasAddition();
    return;
  }
  setPendingCanvasAddition({
    kind: 'problem',
    id,
    position,
  });
}

export function peekPendingProblemDrop(itemId: string): PendingProblemDrop | null {
  const id = normalizeId(itemId);
  const current = peekPendingCanvasAddition();
  if (!id || !current || current.kind !== 'problem' || current.id !== id) {
    return null;
  }
  return {
    itemId: current.id,
    position: current.position ? { ...current.position } : { x: 0, y: 0 },
  };
}

/** Returns the saved pointer and clears the pending entry when the item id matches. */
export function consumePendingProblemDrop(itemId: string): { x: number; y: number } | null {
  const hit = peekPendingProblemDrop(itemId);
  if (!hit) return null;
  pendingAddition = null;
  writeSessionStorage(null);
  return { ...hit.position };
}

export function clearPendingProblemDrop(): void {
  pendingAddition = null;
  writeSessionStorage(null);
}
