import type { ComponentType, ReactNode } from 'react';

export type MemoryReaderSection =
  'chapters' | 'cast' | 'wings' | 'appliances' | 'crafted' | 'pillars';

interface MemoryLanguageBiblePageProps {
  readonly canvas?: ReactNode;
  readonly section?: MemoryReaderSection | undefined;
  readonly onCloseSection?: (() => void) | undefined;
  readonly embedded?: boolean | undefined;
  readonly activeChapterId?: string | null | undefined;
  readonly onOpenChapter?: ((chapterId: string) => void) | undefined;
  readonly onCloseChapter?: (() => void) | undefined;
  readonly onOpenGrammarSpec?: (() => void) | undefined;
  readonly onExploreRooms?: (() => void) | undefined;
  readonly mark?: ReactNode;
}

interface GrammarSpecDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

interface MemoryRoomsContentProps {
  readonly embedded?: boolean | undefined;
  readonly requestedRoomSlug?: string | undefined;
  readonly onGoFoyer?: (() => void) | undefined;
}

interface CityWorldStageProps {
  readonly chamberId?: string | undefined;
  readonly onSelectChamber?: ((chamberId: string) => void) | undefined;
  readonly onExit?: (() => void) | undefined;
  readonly showStageHeader?: boolean | undefined;
}

export interface CityWorldCardMeta {
  readonly id: string;
  readonly kind: '3d';
  readonly name: string;
  readonly eyebrow: string;
  readonly tagline: string;
  readonly roomCount: number;
}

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

export interface PalaceWorldSnapshot {
  readonly lastPalaceId: string | null;
  readonly remembered: Readonly<Record<string, number>>;
}

interface PalaceWorldStageProps {
  readonly worldId: string;
  readonly onExit: () => void;
  readonly showStageHeader?: boolean | undefined;
  readonly exitAction?: ReactNode;
}

type BibleModule = { default: ComponentType<MemoryLanguageBiblePageProps> };
type PatternVerseModule = { default: ComponentType };
type GrammarDrawerModule = { default: ComponentType<GrammarSpecDrawerProps> };
type RoomsModule = { default: ComponentType<MemoryRoomsContentProps> };
type CityStageModule = {
  CityWorldStage: ComponentType<CityWorldStageProps>;
  BIG_O_CITY_WORLD_CARD: CityWorldCardMeta;
};
type PalaceStageModule = {
  PalaceWorldStage: ComponentType<PalaceWorldStageProps>;
  PALACE_WORLD_CARDS: readonly PalaceWorldCardMeta[];
  readPalaceWorldSnapshot: () => PalaceWorldSnapshot;
};

const hostLoaders: {
  bible: (() => Promise<BibleModule>) | null;
  patternVerse: (() => Promise<PatternVerseModule>) | null;
  grammarDrawer: (() => Promise<GrammarDrawerModule>) | null;
  rooms: (() => Promise<RoomsModule>) | null;
  cityStage: (() => Promise<CityStageModule>) | null;
  palaceStage: (() => Promise<PalaceStageModule>) | null;
} = {
  bible: null,
  patternVerse: null,
  grammarDrawer: null,
  rooms: null,
  cityStage: null,
  palaceStage: null,
};

export function registerMemoryHubHosts(hosts: {
  bible: () => Promise<BibleModule>;
  patternVerse: () => Promise<PatternVerseModule>;
  grammarDrawer: () => Promise<GrammarDrawerModule>;
  rooms: () => Promise<RoomsModule>;
  cityStage: () => Promise<CityStageModule>;
  palaceStage: () => Promise<PalaceStageModule>;
}): void {
  hostLoaders.bible = hosts.bible;
  hostLoaders.patternVerse = hosts.patternVerse;
  hostLoaders.grammarDrawer = hosts.grammarDrawer;
  hostLoaders.rooms = hosts.rooms;
  hostLoaders.cityStage = hosts.cityStage;
  hostLoaders.palaceStage = hosts.palaceStage;
}

export function loadMemoryHubBible(): Promise<BibleModule> {
  if (!hostLoaders.bible) {
    return Promise.reject(new Error('Memory Language bible host is not registered'));
  }
  return hostLoaders.bible();
}

export function loadMemoryHubPatternVerse(): Promise<PatternVerseModule> {
  if (!hostLoaders.patternVerse) {
    return Promise.reject(new Error('Pattern Verse host is not registered'));
  }
  return hostLoaders.patternVerse();
}

export function loadMemoryHubGrammarDrawer(): Promise<GrammarDrawerModule> {
  if (!hostLoaders.grammarDrawer) {
    return Promise.reject(new Error('Grammar spec drawer host is not registered'));
  }
  return hostLoaders.grammarDrawer();
}

export function loadMemoryHubRooms(): Promise<RoomsModule> {
  if (!hostLoaders.rooms) {
    return Promise.reject(new Error('Memory Rooms host is not registered'));
  }
  return hostLoaders.rooms();
}

export function loadMemoryHubCityStage(): Promise<CityStageModule> {
  if (!hostLoaders.cityStage) {
    return Promise.reject(new Error('BigO City stage host is not registered'));
  }
  return hostLoaders.cityStage();
}

export function loadMemoryHubPalaceStage(): Promise<PalaceStageModule> {
  if (!hostLoaders.palaceStage) {
    return Promise.reject(new Error('Memory Palaces stage host is not registered'));
  }
  return hostLoaders.palaceStage();
}
