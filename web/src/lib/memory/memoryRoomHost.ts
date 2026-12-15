import type { ComponentType } from 'react';

/**
 * Props of the "Similar problems" dialog. `item` is the catalog item the
 * problem page shows; it is typed loosely because `@/lib` sits below the
 * catalog types.
 */
export type ProblemSimilarDialogProps = Readonly<{
  open: boolean;
  onClose: () => void;
  item: unknown;
}>;

type DialogModule = { default: ComponentType<ProblemSimilarDialogProps> };

let loadDialog: (() => Promise<DialogModule>) | null = null;

/**
 * Routing registers the dialog, which walks memory rooms side by side, so the
 * problem masthead's similar-problems button never imports the room UI.
 */
export function registerProblemSimilarDialog(load: () => Promise<DialogModule>): void {
  loadDialog = load;
}

/** False when no dialog is registered (the Memory Language suite is not mounted). */
export function hasProblemSimilarDialog(): boolean {
  return loadDialog !== null;
}

export function loadProblemSimilarDialog(): Promise<DialogModule> {
  if (!loadDialog) return Promise.reject(new Error('Similar problems dialog is not registered'));
  return loadDialog();
}

/** What a memory room's expanded key shows: the room decoder over one painted plate. */
export type MemoryRoomKeySpec = Readonly<{
  key: string;
  assetPath?: string;
  assetKey?: string;
  title: string;
  roomName: string;
  kindLabel: string;
  encoding: string;
  route?: string;
  variantLabel?: string;
  ordinal?: number;
  total?: number;
  difficulty?: string;
  hasMotion?: boolean;
  imageWidth?: number | null;
  imageHeight?: number | null;
  /** Display-only legacy copy. Character identity is never inferred from it. */
  anchorLabel?: string;
  /** Display-only catalog metadata. Character identity is never inferred from it. */
  tags?: readonly string[];
}>;

type KeyExplorerModule = { default: ComponentType<{ spec: MemoryRoomKeySpec }> };

let loadKeyExplorer: (() => Promise<KeyExplorerModule>) | null = null;

/**
 * Routing registers the decoder behind a room's expanded key, so dialog hosts
 * (mind maps, room previews) never import the room decoder.
 */
export function registerMemoryRoomKeyExplorer(load: () => Promise<KeyExplorerModule>): void {
  loadKeyExplorer = load;
}

export function loadMemoryRoomKeyExplorer(): Promise<KeyExplorerModule> {
  if (!loadKeyExplorer) return Promise.reject(new Error('Memory room key is not registered'));
  return loadKeyExplorer();
}
