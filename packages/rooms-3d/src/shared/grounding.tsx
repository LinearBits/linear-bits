/**
 * The patch of shade that ties an object to whatever it is standing on.
 *
 * Four base treatments grew up across the anchor sets — a slab, a sled, a stage,
 * and nothing at all — and none of them produces a contact shadow. That is fine
 * in the two views that light the room, and wrong in the other two: the
 * dollhouse strips `castShadow` from every prop because a trinket 25 units away
 * casts a shadow smaller than a pixel, and the walk view runs with shadows off
 * entirely. In both of those a figure standing on a plinth has nothing under it,
 * and a figure with nothing under it does not look like it is standing — it
 * looks pasted on.
 *
 * Deliberately OPAQUE. A transparent disc is the obvious way to fade one out,
 * and it is the one thing `StaticBatch` refuses to merge: twenty-four of them
 * would be twenty-four permanently unbatchable draw calls in the exact view
 * whose problem is unbatched anchor draws. So the falloff is made of concentric
 * opaque rings, which merge into a handful of draws for the whole field, and
 * `on` is the colour of the surface underneath — a shadow is that surface
 * darkened, not a grey sticker laid over it.
 */

import { PALETTE, shade } from './materials';
import { Cylinder, type Vec3 } from './primitives';

/**
 * Ring radius as a fraction of the whole, and how far its tone is dropped.
 *
 * Two, not the four the first cut used. Every extra ring is another mesh under
 * every figure in the field and another material to bucket, and the overview's
 * merge-escape budget caught it: a soft four-step falloff at reading distance
 * is a hard two-step one at dollhouse distance, for twice the draws. A dark
 * core with a lighter skirt is how a painted contact shadow has always worked.
 */
const RINGS = [
  { span: 1, dark: -0.16 },
  { span: 0.62, dark: -0.34 },
] as const;

/** Vertical pitch between rings — enough to order them, too little to see. */
const LIFT = 0.0012;

export type GroundingProps = {
  /** Radius of the outermost ring, in the caller's own space. */
  radius?: number;
  /** Colour of the surface it lies on. The shadow is this, darkened. */
  on?: string;
  position?: Vec3;
  /** 'low' keeps only the core, which is the ring that does the work. */
  detail?: 'low' | 'high';
};

export function Grounding({
  radius = 0.2,
  on = PALETTE.stoneLight,
  position = [0, 0, 0],
  detail = 'high',
}: GroundingProps) {
  const rings = detail === 'high' ? RINGS : [RINGS[1]];
  return (
    <group position={position}>
      {rings.map((ring, index) => (
        <Cylinder
          key={ring.span}
          position={[0, LIFT * (index + 1), 0]}
          radiusTop={radius * ring.span}
          height={LIFT}
          segments={16}
          color={shade(on, ring.dark)}
          finish="stone"
          // A shadow neither casts nor receives one. Clearing both also keeps
          // every ring in one batching bucket per tone.
          castShadow={false}
          receiveShadow={false}
        />
      ))}
    </group>
  );
}
