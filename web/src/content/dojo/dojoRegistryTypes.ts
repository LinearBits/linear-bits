import type { LucideIcon } from 'lucide-react';
import type { ProblemArcadeEngineKind } from './problem-arcade/problemArcadeEngines';

type DojoRealmId = 'warmup' | 'linear' | 'graph' | 'strategy';
type DojoSheetSize = 'compact' | 'wide' | 'canvas';
type DojoMobileSupport = 'full' | 'desktop-only';

export interface DojoGameMeta {
  id: string;
  title: string;
  /** One-line pitch shown on the hub card. */
  tagline: string;
  /** The algorithm concept the game drills. */
  concept: string;
  icon: LucideIcon;
  /** Whether the game has a complete phone interaction model. */
  mobileSupport: DojoMobileSupport;
  /** Total levels — used for hub progress; must match the game's level list. */
  levelCount: number;
  /** Card accent gradient stops. */
  c1: string;
  c2: string;
}

export interface DojoGameDefinition extends Omit<DojoGameMeta, 'levelCount'> {
  /** Canonical persisted level ids; levelCount is derived from this list. */
  levelIds: readonly string[];
  realm: DojoRealmId;
  sheetSize: DojoSheetSize;
  /** Suggested hub learning order. */
  order: number;
  /**
   * The per-problem engine this game doubles as, when a training family plays
   * as it. Games with no kind (Vim) are catalog-only.
   * Every other registry keyed by engine kind is derived from this field.
   */
  arcadeKind?: ProblemArcadeEngineKind;
}
