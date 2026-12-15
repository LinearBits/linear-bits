import { useSyncExternalStore } from 'react';

export interface PlatformPaletteCommand {
  readonly id: string;
  readonly label: string;
  readonly hint?: string | undefined;
  readonly keywords?: readonly string[] | undefined;
  readonly run: () => void;
}

const EMPTY_COMMANDS: readonly PlatformPaletteCommand[] = [];
let currentCommands: readonly PlatformPaletteCommand[] = EMPTY_COMMANDS;
const listeners = new Set<() => void>();

export function setPlatformPaletteCommands(next: readonly PlatformPaletteCommand[]): void {
  currentCommands = next;
  for (const listener of listeners) listener();
}

export function clearPlatformPaletteCommands(): void {
  if (currentCommands.length === 0) return;
  currentCommands = EMPTY_COMMANDS;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): readonly PlatformPaletteCommand[] {
  return currentCommands;
}

export function usePlatformPaletteCommands(): readonly PlatformPaletteCommand[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
