/**
 * The Big O City cast — shared contract.
 *
 * Every figure in `./` is one of OUR characters (`src/pattern-verse/characters.ts`),
 * modelled so an anchor can stand it on a plinth and pose it. Humanoids are
 * dressings of the shared `Character` rig in `../character.tsx`; the bespoke
 * bodies (a tortoise, a lizard, a duck, a badger, a CRT robot, a hole of
 * static) each publish their own handles so an anchor can drive them off the
 * same clock as everyone else.
 *
 * Three contracts from `../anchorTypes.ts` hold for every figure and are
 * enforced by `cast.test.tsx`: no lights, nothing random, no negative scale.
 * A fourth is the city's own: a figure stands its CANON height (below) at
 * `scale = 1`, so H is always the tallest human in any room and Tya the
 * smallest — the series bible's height order is a memory cue in itself.
 */

import type { ReactNode } from 'react';
import type { Vec3 } from '../../shared/primitives';
import type { CharacterDetail, CharacterRig } from '../../shared/character';

/**
 * Standing height in metres at `scale = 1`, measured feet-to-crown (hats and
 * hair excluded — a hat may add up to ~15%). Derived from the bible: H is the
 * tallest human, Bruno the biggest frame, Tya the smallest, Bitty knee-high.
 * The shared `Character` is 0.95 m at scale 1, so a humanoid's internal scale
 * is `height / 0.95`.
 */
export const CAST_HEIGHT = {
  'h-detective': 0.86,
  'bruno-uno': 0.8,
  'professor-quest': 0.76,
  'ness-detective': 0.72,
  'hipster-pete': 0.7,
  'dex-spellman': 0.66,
  dash: 0.66,
  'link-lincoln': 0.64,
  'ben-detective': 0.62,
  gigabyte: 0.6,
  'leo-inventor': 0.56,
  badger: 0.55,
  'mr-null': 0.55,
  'tya-detective': 0.52,
  'buck-quackers': 0.5,
  bitty: 0.45,
  buffer: 0.3,
} as const satisfies Readonly<Record<string, number>>;

export type CityCharacterId = keyof typeof CAST_HEIGHT;

/** Props every cast figure accepts. Humanoids honour all of them; bespoke bodies ignore the rig fields. */
export type CastFigureProps = {
  position?: Vec3 | undefined;
  rotation?: Vec3 | undefined;
  /** Multiplies the canon height. 1 = canon. */
  scale?: number | undefined;
  detail: CharacterDetail;
  /** The locus accent — for the ONE element on the figure that must pop. */
  color: string;
  /** Selected: allowed to glow. Motion is the anchor's business, via the rig/handles. */
  active: boolean;
  /** Humanoids only: the shared rig, so the anchor can `poseCharacter` it. */
  rig?: CharacterRig;
  /** Humanoids only: fixed-pose hands when no rig is given. */
  leftHand?: Vec3;
  rightHand?: Vec3;
  /** Humanoids only: face the other way (reflected hands, never a negative scale). */
  mirror?: boolean;
  /** Humanoids only: props hung off a wrist so they travel with the arm. */
  leftHold?: ReactNode;
  rightHold?: ReactNode;
  /** Extra props in body space, rendered last. */
  children?: ReactNode;
};
