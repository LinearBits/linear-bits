import type { LucideIcon } from 'lucide-react';
import {
  ROOM_TIME_GLYPHS,
  SPATIAL_CUE_LAYERS,
  SPATIAL_ROOM_GLYPHS,
  type SpatialRoomCueId,
  type SpatialSubjectPosition,
} from './spatialRoomGlyphs';

type RoomTimeCueId = keyof typeof ROOM_TIME_GLYPHS;

export interface SpatialRoomCue {
  readonly id: SpatialRoomCueId;
  readonly name: string;
  readonly meaning: string;
  readonly prompt: string;
  readonly glyph: LucideIcon;
  readonly subjectPosition: SpatialSubjectPosition;
  readonly subjectOcclusion: 'none' | 'glass' | 'foreground';
}

const cue = (
  id: SpatialRoomCueId,
  name: string,
  meaning: string,
  prompt: string,
): SpatialRoomCue => ({
  id,
  name,
  meaning,
  prompt,
  glyph: SPATIAL_ROOM_GLYPHS[id],
  subjectPosition: SPATIAL_CUE_LAYERS[id].subjectPosition,
  subjectOcclusion: SPATIAL_CUE_LAYERS[id].subjectOcclusion,
});

export const SPATIAL_ROOM_CUES: readonly SpatialRoomCue[] = [
  cue(
    'inside',
    'Inside',
    'Your picture sits inside a glass jar.',
    'Squeeze your picture into the jar so the glass surrounds it on every side.',
  ),
  cue(
    'under',
    'Under',
    'Your picture shelters underneath a table.',
    'Place your picture beneath the tabletop, with the table legs on either side.',
  ),
  cue(
    'on-top',
    'On top',
    'Your picture rests directly on a shelf.',
    'Balance your picture on the shelf, touching the surface that holds its weight.',
  ),
  cue(
    'above',
    'Above',
    'Your picture hangs above the table with a clear gap below.',
    'Suspend your picture from the ceiling above the table, leaving visible air underneath.',
  ),
  cue(
    'behind',
    'Behind',
    'Your picture peeks from behind a curtain.',
    'Hide most of your picture behind the curtain and let one side peek out.',
  ),
  cue(
    'in-front',
    'In front',
    'Your picture blocks the lower part of a door.',
    'Put your picture in front of the door so someone entering would have to step around it.',
  ),
  cue(
    'between',
    'Between',
    'Your picture stands between two pillars.',
    'Place your picture in the gap with one pillar on each side.',
  ),
  cue(
    'beside',
    'Beside',
    'Your picture rests beside a chair.',
    'Set your picture next to the chair, side by side on the same floor.',
  ),
  cue(
    'entry',
    'At the entrance',
    'Your picture sits across the doorway threshold.',
    'Put your picture on the threshold so you must step over it when entering.',
  ),
  cue(
    'corner',
    'In the corner',
    'Your picture sits where two walls meet.',
    'Tuck your picture into the room corner, touching the meeting point of the two walls.',
  ),
  cue(
    'near',
    'Near',
    'Your picture is large and close to the viewer.',
    'Bring your picture into the foreground, close enough to reach out and touch.',
  ),
  cue(
    'far',
    'Far',
    'Your picture is small at the back of the room.',
    'Place your picture against the far wall and imagine walking across the room to reach it.',
  ),
];

export interface RoomTimeCue {
  readonly id: RoomTimeCueId;
  readonly name: string;
  readonly meaning: string;
  readonly time: '06:00' | '12:00' | '18:00' | '00:00';
  readonly glyph: LucideIcon;
}

export const ROOM_TIME_CUES: readonly RoomTimeCue[] = [
  {
    id: 'dawn',
    name: 'Dawn',
    meaning: 'The sun rises low on the horizon and throws a long shadow.',
    time: '06:00',
    glyph: ROOM_TIME_GLYPHS.dawn,
  },
  {
    id: 'noon',
    name: 'Noon',
    meaning: 'The sun is high overhead and the shadow is short.',
    time: '12:00',
    glyph: ROOM_TIME_GLYPHS.noon,
  },
  {
    id: 'dusk',
    name: 'Dusk',
    meaning: 'The sun sinks toward the horizon and the shadow stretches out.',
    time: '18:00',
    glyph: ROOM_TIME_GLYPHS.dusk,
  },
  {
    id: 'night',
    name: 'Night',
    meaning: 'A moon and stars replace the sun in a dark sky.',
    time: '00:00',
    glyph: ROOM_TIME_GLYPHS.night,
  },
];
