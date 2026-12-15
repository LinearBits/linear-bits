/**
 * How this screen shows the board while sharing — local to this browser, never
 * published:
 *
 * - `audiencePreview`: render exactly what a guest gets (the shared document
 *   through the room's policy, no local layer), read-only.
 * - `screenSafe`: presenting or screen sharing — hide the private layer,
 *   interviewer cards (scorecards, notes), presenter notes and notifications.
 *   `html[data-board-screen-safe]` is set so CSS and other features (the
 *   presenter's notes, toasts) can step aside; read it with `useScreenShareSafe`.
 */
import { useSyncExternalStore } from 'react';

export interface BoardShareView {
  audiencePreview: boolean;
  screenSafe: boolean;
}

const SCREEN_SAFE_KEY = 'linear-pad:board-screen-safe';
const SCREEN_SAFE_ATTRIBUTE = 'data-board-screen-safe';

function readScreenSafe(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SCREEN_SAFE_KEY) === '1';
  } catch {
    return false;
  }
}

let state: BoardShareView = { audiencePreview: false, screenSafe: readScreenSafe() };
const listeners = new Set<() => void>();

function applyAttribute(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.toggleAttribute(SCREEN_SAFE_ATTRIBUTE, state.screenSafe);
}
applyAttribute();

function set(patch: Partial<BoardShareView>): void {
  const next = { ...state, ...patch };
  if (next.audiencePreview === state.audiencePreview && next.screenSafe === state.screenSafe)
    return;
  state = next;
  applyAttribute();
  try {
    if (state.screenSafe) sessionStorage.setItem(SCREEN_SAFE_KEY, '1');
    else sessionStorage.removeItem(SCREEN_SAFE_KEY);
  } catch {
    // Private mode: the switch still works for this page.
  }
  for (const listener of listeners) listener();
}

function getBoardShareView(): BoardShareView {
  return state;
}

function subscribeBoardShareView(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setAudiencePreview(on: boolean): void {
  set({ audiencePreview: on });
}

export function setScreenSafe(on: boolean): void {
  set({ screenSafe: on });
}

export function useBoardShareView(): BoardShareView {
  return useSyncExternalStore(subscribeBoardShareView, getBoardShareView, getBoardShareView);
}
