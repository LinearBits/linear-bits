let pendingTitle: string | null = null;
let activeTitle: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function requestStudyBoard(title: string): void {
  pendingTitle = title.trim().slice(0, 200) || 'Untitled study board';
  activeTitle = pendingTitle;
  emit();
}

/** The launch bridge can already be mounted when My interviews asks again. */
export function subscribeStudyBoardRequest(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Forget the requested title once the room reports its own: it only existed
 * to label the chrome before the first sync, and a stale one leaked into the
 * next board opened by search.
 */
export function settleStudyBoardTitle(): void {
  activeTitle = null;
}

export function takeStudyBoardRequest(): string | null {
  const title = pendingTitle;
  pendingTitle = null;
  return title;
}

export function peekStudyBoardRequest(): string | null {
  return activeTitle;
}

export function peekPendingStudyBoardRequest(): string | null {
  return pendingTitle;
}

export function clearStudyBoardRequest(): void {
  pendingTitle = null;
  activeTitle = null;
}
