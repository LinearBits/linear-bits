/**
 * Dollhouse daylight for every palace.
 *
 * The atmosphere fog distances in the palace JSON were written for a camera
 * standing inside the room. The studio camera sits several metres outside, so
 * those numbers would swallow the set. Haze is scaled from the camera distance
 * instead, and the JSON daylight name only picks the colour of the rig.
 */

export type DaylightColors = {
  /** Warm key from the sun side. */
  key: string;
  /** Cooler fill so the shade side keeps colour. */
  fill: string;
  /** Sky colour for the hemisphere. */
  sky: string;
  /** Warm bounce off the floor. */
  ground: string;
};

const RIGS = {
  morning: {
    key: '#fff4e0',
    fill: '#d5e4f2',
    sky: '#d7e7f5',
    ground: '#e7c99a',
  },
  afternoon: {
    key: '#fff1d4',
    fill: '#d4e3f4',
    sky: '#c9ddf0',
    ground: '#e8c48a',
  },
  dusk: {
    key: '#ffd0a8',
    fill: '#d4c2e4',
    sky: '#c4b4d8',
    ground: '#e8b48a',
  },
} as const satisfies Record<string, DaylightColors>;

export const ROOM_AMBIENT = 0.32;
export const ROOM_KEY_INTENSITY = 1.7;
export const ROOM_FILL_INTENSITY = 0.4;
export const ROOM_SKY_INTENSITY = 0.45;
export const ROOM_EXPOSURE = 1.12;

/** Unknown names fall back to afternoon, which is what most palaces author. */
export function daylightColors(daylight: string): DaylightColors {
  if (daylight === 'morning' || daylight === 'afternoon' || daylight === 'dusk') {
    return RIGS[daylight];
  }
  return RIGS.afternoon;
}

/**
 * Near haze starts just past the furniture. Far haze meets the surround
 * beyond the back wall.
 */
export function roomHaze(distance: number): readonly [near: number, far: number] {
  return [distance * 0.85, distance * 2.2];
}
