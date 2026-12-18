import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, Sphere, type Vec3 } from '../../primitives';
import type { RoomDetail } from '../../types';
import { SHELF_DEPTH, SHELF_HEAD, PAGE } from './goodsAndShelving';

/**
 * Stock board: a japanned board nailed to two battens, ruled into columns in
 * chalk, a bay letter stencilled at its head, a ledge along the bottom and the
 * week's chits spiked to one corner.
 *
 * The chalk is what turns a dark rectangle into something somebody writes on,
 * so the rules and the stencil survive down to 'low'. The tally strokes are
 * 6 mm of chalk and wait for the camera to be in the room before they exist.
 */
export function StockBoard({
  width,
  height,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  height: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const board = shade(PALETTE.iron, -0.08);
  const chalk = shade(PALETTE.linen, 0.1);
  const columns = detail === 'low' ? 1 : 2;
  /** Front face of the boarding; everything chalked or pinned sits just off it. */
  const face = 0.038;
  return (
    <group>
      {/* Battens. The board is nailed OFF the plaster — that shadow gap is what
          stops it reading as a rectangle painted onto the wall. */}
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[0.046, height + 0.07, 0.02]}
          position={[side * (width / 2 - 0.05), 0, 0.01]}
          color={PALETTE.walnutDark}
          finish="timber"
          castShadow={false}
        />
      ))}
      <Box
        size={[width, height, 0.018]}
        position={[0, 0, 0.029]}
        color={board}
        finish="paintedTrim"
      />
      {Array.from({ length: columns }, (_, index) => (
        <Box
          key={`rule-${index}`}
          size={[0.006, height - 0.09, 0.004]}
          position={[width * (-0.5 + (index + 1) / (columns + 1)), -0.014, face]}
          color={chalk}
          finish="fabric"
          castShadow={false}
        />
      ))}
      {/* Bay letter, in the same paint as the stencils on the crates. */}
      <Box
        size={[Math.min(0.12, width * 0.17), 0.05, 0.005]}
        position={[-width / 2 + 0.1, height / 2 - 0.06, face]}
        color={accent}
        finish="paintedTrim"
        castShadow={false}
      />
      {/* A ledge rather than a bottom rail: deep enough to hold a stub. */}
      <Box
        size={[width + 0.06, 0.026, 0.07]}
        position={[0, -height / 2 - 0.012, 0.048]}
        color={PALETTE.oakLight}
        finish="timber"
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[width * 0.24, -height / 2 + 0.011, 0.05]}
            rotation={[0, seededRange(seed, 3, -0.6, 0.6), Math.PI / 2]}
            radiusTop={0.009}
            height={0.052}
            segments={8}
            color={chalk}
            finish="ceramic"
            castShadow={false}
          />
          {/* Two chits on the spike, the top one curled off true. */}
          <Box
            size={[0.086, 0.112, 0.004]}
            position={[width / 2 - 0.115, -height * 0.06, face + 0.004]}
            rotation={[0, 0, seededRange(seed, 5, -0.18, -0.04)]}
            color={shade(PALETTE.render, 0.05)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.078, 0.104, 0.004]}
            position={[width / 2 - 0.132, -height * 0.04, face + 0.01]}
            rotation={[0, 0, seededRange(seed, 7, 0.05, 0.22)]}
            color={PAGE}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
      {immersive ? (
        <>
          <Cylinder
            position={[width / 2 - 0.118, height * 0.02, face + 0.014]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.005}
            height={0.028}
            segments={6}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          {[0, 1].map((row) => (
            <Box
              key={`tally-${row}`}
              size={[width * 0.19, 0.006, 0.004]}
              position={[-width * 0.23, height * (0.16 - row * 0.19), face]}
              rotation={[0, 0, seededRange(seed, row * 4 + 9, -0.05, 0.05)]}
              color={chalk}
              finish="fabric"
              castShadow={false}
            />
          ))}
        </>
      ) : null}
    </group>
  );
}

/**
 * Peg rail: a batten of turned pegs by the door, the keeper's apron on one and
 * a hank of twine on the next. At full detail a peg is left empty on purpose —
 * a rail with something on every peg reads as a display, not as a rail in use.
 *
 * The apron is a bib, a skirt and a waist tape hung at three different angles,
 * because one flat panel hanging off a peg reads as a towel.
 */
export function PegRail({
  width,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  // A peg every 16 cm or so. The pocket the rail lands in can be a quarter of a
  // metre wide, and three pegs crammed into that reads as a comb.
  const pegs = Math.max(2, Math.min(detail === 'low' ? 2 : 3, Math.floor(width / 0.16)));
  const at = (index: number) => -width / 2 + (width * (index + 0.5)) / pegs;
  const canvas = shade(PALETTE.linen, -0.14);
  const hemp = shade(PALETTE.linen, -0.2);
  const lean = seededRange(seed, 2, -0.06, 0.06);
  // The apron is cut to the rail, so a short rail carries a narrow apron rather
  // than one that hangs off both ends of the batten it is pegged to.
  const skirt = Math.min(0.28, width * 0.72);
  const bib = skirt * 0.68;
  const twine = Math.min(0.068, width * 0.26);
  return (
    <group>
      <Box
        size={[width, 0.085, 0.026]}
        position={[0, 0, 0.013]}
        color={PALETTE.walnut}
        finish="timber"
      />
      {Array.from({ length: pegs }, (_, index) => (
        <Cylinder
          key={`peg-${index}`}
          position={[at(index), -0.004, 0.076]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={0.014}
          radiusBottom={0.02}
          height={0.1}
          segments={8}
          color={shade(PALETTE.walnut, 0.12)}
          finish="polishedTimber"
        />
      ))}
      <Box
        size={[bib, 0.2, 0.014]}
        position={[at(0) + 0.012, -0.135, 0.058]}
        rotation={[0.05, 0.05, lean]}
        color={canvas}
        finish="fabric"
      />
      <Box
        size={[skirt, 0.34, 0.016]}
        position={[at(0) + 0.024, -0.4, 0.064]}
        rotation={[0.1, -0.04, lean - 0.05]}
        color={shade(canvas, -0.08)}
        finish="fabric"
      />
      {detail === 'high' ? (
        <Box
          size={[skirt * 1.07, 0.028, 0.018]}
          position={[at(0) + 0.018, -0.238, 0.066]}
          rotation={[0, 0, lean * 0.5]}
          color={shade(accent, -0.24)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      {/* Twine: the roll hangs UNDER the peg on a loop of its own cord. A roll
          balanced on the peg would have nothing holding it there. */}
      <Cylinder
        position={[at(1), -0.02 - twine, 0.082]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={twine}
        height={0.05}
        segments={12}
        color={hemp}
        finish="fabric"
      />
      {detail === 'high' ? (
        <Box
          size={[0.022, 0.1, 0.02]}
          position={[at(1), -0.03, 0.082]}
          rotation={[0, 0, 0.05]}
          color={shade(hemp, -0.12)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      {immersive ? (
        <>
          {Array.from({ length: pegs }, (_, index) => (
            <Sphere
              key={`knob-${index}`}
              position={[at(index), -0.004, 0.128]}
              radius={0.021}
              segments={10}
              color={shade(PALETTE.walnut, 0.16)}
              finish="polishedTimber"
              castShadow={false}
            />
          ))}
          <Box
            size={[skirt * 0.96, 0.03, 0.02]}
            position={[at(0) + 0.03, -0.556, 0.066]}
            rotation={[0.1, -0.04, lean - 0.05]}
            color={shade(canvas, -0.2)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * Counter scale hung off the head of a rack: an iron standard bolted to a front
 * post, a braced arm cantilevered over the walkway, and a brass pan swinging on
 * three chains.
 *
 * It lives in the one band a store leaves empty — between the head of the
 * shelving and the cornice — and it is the only hanging disc in a room made of
 * boxes, which is what makes it carry from the far wall as well as from arm's
 * length. Everything is measured off the bay it is bolted to, so it follows the
 * rack out rather than standing at a distance of its own.
 */
export function RackScale({ immersive }: { immersive: boolean }) {
  const pan = 0.15;
  /** Strapped to the outer face of the front post, the only timber on a rack
      thick enough to take a coach screw. */
  const post = SHELF_DEPTH / 2 - 0.02;
  const arm = 0.2;
  const armY = SHELF_HEAD + 0.36;
  /** The pan floor rides clear above the rack head, out of a walker's way. */
  const panY = SHELF_HEAD + 0.04;
  const eyeY = armY - 0.05;
  const panZ = post + arm * 0.9;
  const drop = eyeY - (panY + 0.056);
  /** Chains splay from one eye out to the pan rim; the run sets their lean. */
  const splay = pan * 0.86;
  const tilt = Math.atan2(splay, drop);
  const brace = 0.13;
  return (
    <group>
      <Box
        size={[0.036, armY - SHELF_HEAD + 0.04, 0.036]}
        position={[0, (armY + SHELF_HEAD - 0.04) / 2, post]}
        color={PALETTE.iron}
        finish="iron"
      />
      <Box
        size={[0.028, 0.028, arm]}
        position={[0, armY, post + arm / 2]}
        color={PALETTE.iron}
        finish="iron"
      />
      <Box
        size={[0.022, 0.02, Math.hypot(brace, arm * 0.8)]}
        position={[0, armY - brace / 2 - 0.014, post + arm * 0.4]}
        rotation={[-Math.atan2(brace, arm * 0.8), 0, 0]}
        color={shade(PALETTE.iron, -0.1)}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, eyeY + 0.02, panZ]}
        radiusTop={0.01}
        height={0.05}
        segments={8}
        color={shade(PALETTE.iron, 0.1)}
        finish="iron"
        castShadow={false}
      />
      {[0, 1, 2].map((index) => (
        <group key={index} position={[0, eyeY, panZ]} rotation={[0, (index * 2 * Math.PI) / 3, 0]}>
          <Cylinder
            position={[splay / 2, -drop / 2, 0]}
            rotation={[0, 0, tilt]}
            radiusTop={0.0055}
            height={Math.hypot(splay, drop)}
            segments={6}
            color={shade(PALETTE.iron, 0.06)}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}
      <Cylinder
        position={[0, panY + 0.028, panZ]}
        radiusTop={pan}
        radiusBottom={pan * 0.76}
        height={0.056}
        segments={16}
        color={PALETTE.brass}
        finish="brass"
      />
      {/* Rolled rim standing proud of the pan floor — the same seam that turns
          a cylinder into pressed metal on the tins. */}
      <Cylinder
        position={[0, panY + 0.056, panZ]}
        radiusTop={pan * 1.03}
        radiusBottom={pan * 0.99}
        height={0.014}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {immersive ? (
        /* A weight left standing in the pan, which is how a scale is found in a
           store and never how one is drawn. */
        <Cylinder
          position={[0.03, panY + 0.042, panZ + 0.02]}
          radiusTop={0.04}
          radiusBottom={0.05}
          height={0.076}
          segments={10}
          color={shade(PALETTE.iron, -0.06)}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Bare bulb in an enamel shade, the room's only light. */
export function HangingBulb({
  position,
  height,
  cast,
}: {
  position: Vec3;
  height: number;
  cast: boolean;
}) {
  // Length of cord below the ceiling rose. Everything below is placed at
  // `height - drop`, so the shade hangs off the CEILING; the old
  // `height - 0.62` inverted that and left the lamp floating at knee height.
  const drop = Math.min(0.62, Math.max(0.2, height - 1.7));
  return (
    <group position={position}>
      <Cylinder
        position={[0, height - 0.02, 0]}
        radiusTop={0.07}
        height={0.04}
        segments={12}
        color={PALETTE.trim}
        finish="paintedTrim"
        castShadow={false}
      />
      <Cylinder
        position={[0, height - drop / 2, 0]}
        radiusTop={0.008}
        height={drop}
        segments={6}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, height - drop - 0.05, 0]}
        radiusTop={0.2}
        radiusBottom={0.05}
        height={0.16}
        segments={14}
        color={PALETTE.iron}
        finish="iron"
      />
      {/* White enamel inside the shade — the cue that it is a lamp, not a cone. */}
      <Cylinder
        position={[0, height - drop - 0.048, 0]}
        radiusTop={0.185}
        radiusBottom={0.048}
        height={0.15}
        segments={14}
        color={PALETTE.trim}
        finish="ceramic"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.32}
        castShadow={false}
      />
      {/* Rolled rim around the shade mouth. */}
      <Cylinder
        position={[0, height - drop - 0.126, 0]}
        radiusTop={0.203}
        radiusBottom={0.197}
        height={0.016}
        segments={14}
        color={shade(PALETTE.iron, 0.16)}
        finish="iron"
        castShadow={false}
      />
      <Sphere
        position={[0, height - drop - 0.16, 0]}
        radius={0.06}
        segments={12}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.2}
        finish="ceramic"
        castShadow={false}
      />
      {cast ? (
        <pointLight
          position={[0, height - drop - 0.2, 0]}
          color={PALETTE.lampWarm}
          intensity={1.5}
          distance={4.2}
          decay={2}
        />
      ) : null}
    </group>
  );
}
