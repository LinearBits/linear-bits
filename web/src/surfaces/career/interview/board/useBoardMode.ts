/**
 * Per-board mode state with localStorage memory and session envelope publishing.
 *
 * The host can publish the mode so guests see the same canvas emphasis (featured
 * templates and quick-insert highlights). Guests never receive the host's private
 * dock contents.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  BOARD_MODES,
  getBoardMode,
  type BoardModeDefinition,
  type BoardModeId,
} from './boardModeRegistry';

function storageKey(boardKey: string): string {
  return `linear-pad:idea-board-mode:${boardKey}`;
}

function readStoredMode(boardKey: string, fallback: BoardModeId): BoardModeId {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey(boardKey));
    if (raw && BOARD_MODES.some((m) => m.id === raw)) {
      return raw as BoardModeId;
    }
  } catch {
    // LocalStorage access may fail in restricted contexts.
  }
  return fallback;
}

function persistMode(boardKey: string, modeId: BoardModeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(boardKey), modeId);
  } catch {
    // Ignore storage quota errors.
  }
}

export interface UseBoardModeOptions {
  boardKey: string;
  initialPurpose?: 'interview' | 'study' | undefined;
  isHost?: boolean | undefined;
  publishedMode?: string | undefined;
  onPublishMode?: ((mode: BoardModeId) => void) | undefined;
  requestedMode?: BoardModeId | undefined;
}

export interface UseBoardModeReturn {
  modeId: BoardModeId;
  mode: BoardModeDefinition;
  setMode: (nextMode: BoardModeId) => void;
}

export function useBoardMode({
  boardKey,
  initialPurpose = 'interview',
  isHost = true,
  publishedMode,
  onPublishMode,
  requestedMode,
}: UseBoardModeOptions): UseBoardModeReturn {
  const defaultMode: BoardModeId =
    initialPurpose === 'study'
      ? 'study'
      : publishedMode && BOARD_MODES.some((m) => m.id === publishedMode)
        ? (publishedMode as BoardModeId)
        : boardKey.startsWith('room:')
          ? 'interview'
          : 'freeform';

  const [modeId, setModeId] = useState<BoardModeId>(() => {
    // If guest receives an envelope mode, prioritize it
    if (!isHost && publishedMode && BOARD_MODES.some((m) => m.id === publishedMode)) {
      return publishedMode as BoardModeId;
    }
    if (requestedMode && BOARD_MODES.some((m) => m.id === requestedMode)) return requestedMode;
    return readStoredMode(boardKey, defaultMode);
  });
  // The same surface moves between boards (solo → room → solo): each one opens
  // in its own remembered mode, and one with none keeps the mode on screen.
  const [modeKey, setModeKey] = useState(boardKey);
  if (modeKey !== boardKey) {
    setModeKey(boardKey);
    setModeId(
      requestedMode && BOARD_MODES.some((m) => m.id === requestedMode)
        ? requestedMode
        : readStoredMode(boardKey, modeId),
    );
  }

  const hostPublished =
    !isHost && !!publishedMode && BOARD_MODES.some((mode) => mode.id === publishedMode);

  useEffect(() => {
    if (
      requestedMode &&
      BOARD_MODES.some((m) => m.id === requestedMode) &&
      modeId !== requestedMode
    ) {
      setModeId(requestedMode);
      persistMode(boardKey, requestedMode);
    }
  }, [boardKey, modeId, requestedMode]);

  // Guests follow the host's canvas emphasis and remember it for the next load.
  useEffect(() => {
    if (!hostPublished || !publishedMode) return;
    const next = publishedMode as BoardModeId;
    setModeId(next);
    persistMode(boardKey, next);
  }, [hostPublished, publishedMode, boardKey]);

  // The stored mode is the room's mode until the host picks another one.
  useEffect(() => {
    if (!isHost || !onPublishMode) return;
    if (publishedMode === modeId) return;
    onPublishMode(modeId);
  }, [isHost, modeId, publishedMode, onPublishMode]);

  const setMode = useCallback(
    (nextMode: BoardModeId) => {
      if (hostPublished || !BOARD_MODES.some((m) => m.id === nextMode)) {
        return;
      }
      setModeId(nextMode);
      persistMode(boardKey, nextMode);
      if (isHost && onPublishMode) onPublishMode(nextMode);
    },
    [boardKey, hostPublished, isHost, onPublishMode],
  );

  const mode = getBoardMode(modeId);

  return {
    modeId,
    mode,
    setMode,
  };
}
