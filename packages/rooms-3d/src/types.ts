export type Side = 'north' | 'south' | 'east' | 'west';

export type RoomArchetype =
  | 'hall'
  | 'lounge'
  | 'dining'
  | 'kitchen'
  | 'library'
  | 'study'
  | 'store'
  | 'workshop'
  | 'utility'
  | 'sleeping'
  | 'gallery'
  | 'conservatory';

type RoomSceneSpec = Readonly<{
  locusId: string;
  sourceId: string;
  nextLocusId: string | null;
  composition: string;
  secondaryColor: string;
  entryCue: string;
  heroTableau: string;
  signatureProps: readonly [string, string, string];
  soundCue: string;
  transitionCue: string;
  masteryEffect: string;
}>;

export type Room = Readonly<{
  id: string;
  title: string;
  order: number;
  room: string;
  archetype: RoomArchetype;
  floorId: string;
  floor: string;
  position: readonly [number, number, number];
  anchor: string;
  metaphor: string;
  recallCue: string;
  useWhen: string;
  complexity: string;
  pitfall: string;
  skeleton: readonly string[];
  preparation: readonly Readonly<{ kind: string; label: string; cost: string }>[];
  sensory: Readonly<{ sight: string; sound: string; touch: string }>;
  transition: string;
  color: string;
  scene?: RoomSceneSpec;
}>;

type Floor = Readonly<{
  id: string;
  name: string;
  tagline: string;
  routeOrder: number;
  elevation: number;
  ceiling: 'flat' | 'beamed' | 'vaulted' | 'sloped';
  rooms: readonly Readonly<{
    locusId: string;
    name: string;
    archetype: RoomArchetype;
    column: number;
    row: number;
    windowlessSides?: readonly Side[];
    plinth?: boolean;
  }>[];
}>;

type Building = Readonly<{
  bay: Readonly<{ width: number; depth: number }>;
  columns: number;
  rows: number;
  wallHeight: number;
  wallThickness: number;
  storeyHeight: number;
  stairTower: Readonly<{ side: 'east' | 'west'; width: number }> | null;
  entry: Readonly<{ side: Side; column: number }>;
  cutawaySides: readonly Side[];
  roof: Readonly<{
    style: 'gable' | 'hip';
    rise: number;
    overhang: number;
    chimney: Readonly<{ column: number; row: number }> | null;
    dormers: readonly number[];
  }>;
  terrain: Readonly<{ lawn: Readonly<{ width: number; depth: number }>; terrace: boolean }>;
}>;

export type Palace = Readonly<{
  id: string;
  displayOrder: number;
  name: string;
  tagline: string;
  description: string;
  contentVersion: string;
  atmosphere: Readonly<{ background: string; fog: readonly [number, number]; daylight: string }>;
  building: Building;
  floors: readonly Floor[];
  rooms: readonly Room[];
}>;
