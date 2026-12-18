/** Fallback when sibling `linear-memory-language` checkout is absent. */
export interface PalaceWorldCardMeta {
  readonly id: string;
  readonly kind: '2d';
  readonly name: string;
  readonly eyebrow: string;
  readonly tagline: string;
  readonly description: string;
  readonly roomCount: number;
  readonly sceneCount: number;
  readonly accent: string;
  readonly glow: string;
  readonly surface: string;
}

export const PALACE_WORLD_CARDS: readonly PalaceWorldCardMeta[] = [];

export function readPalaceWorldSnapshot() {
  return { lastPalaceId: null as string | null, remembered: {} as Record<string, number> };
}

export interface PalaceWorldStageProps {
  readonly worldId: string;
  readonly onExit: () => void;
  readonly showStageHeader?: boolean | undefined;
  readonly exitAction?: unknown;
}

export function PalaceWorldStage(_props: PalaceWorldStageProps) {
  return null;
}
