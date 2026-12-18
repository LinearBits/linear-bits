import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';
import type { RoomDetail } from '../../types';

/**
 * Ribbon noticeboard: a hessian field in a mitred frame, crossed tapes, and
 * notes pinned under them with their bottom corners lifting away.
 */
export function Noticeboard({
  width,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const height = Math.min(0.62, width * 0.62);
  const notes = detail === 'high' ? 6 : 3;
  const tapes = detail === 'high' ? 3 : 0;
  const diagonal = Math.sqrt(width * width + height * height);
  return (
    <group>
      <Box
        size={[width, height, 0.03]}
        color={shade(PALETTE.oakPale, -0.22)}
        finish="fabric"
        castShadow={false}
      />
      {/* Two patches of lighter weave, so the field is not one flat colour. */}
      {[0, 1].map((patch) => (
        <Box
          key={`weave${patch}`}
          size={[
            width * seededRange(seed, patch + 60, 0.25, 0.45),
            height * seededRange(seed, patch + 62, 0.3, 0.6),
            0.002,
          ]}
          position={[
            seededRange(seed, patch + 64, -width * 0.3, width * 0.3),
            seededRange(seed, patch + 66, -height * 0.25, height * 0.25),
            0.016,
          ]}
          color={shade(PALETTE.oakPale, -0.15)}
          finish="fabric"
          castShadow={false}
        />
      ))}
      {/* Mitred frame. */}
      <Box
        size={[width + 0.06, 0.05, 0.05]}
        position={[0, height / 2 + 0.02, 0.005]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.06, 0.05, 0.05]}
        position={[0, -height / 2 - 0.02, 0.005]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[0.05, height + 0.1, 0.05]}
          position={[side * (width / 2 + 0.03), 0, 0.005]}
          color={PALETTE.walnut}
          finish="polishedTimber"
        />
      ))}
      {/* Tapes stretched corner to corner. */}
      {Array.from({ length: tapes }, (_, index) => (
        <Box
          key={`tape${index}`}
          size={[diagonal * 0.86, 0.012, 0.004]}
          position={[0, -height * 0.26 + index * height * 0.26, 0.018]}
          rotation={[0, 0, (index % 2 === 0 ? 1 : -1) * 0.16]}
          color={shade(accent, -0.24)}
          finish="fabric"
          castShadow={false}
        />
      ))}
      {Array.from({ length: notes }, (_, index) => {
        const x = -width / 2 + 0.1 + ((width - 0.2) * (index % 3)) / 2;
        const y = height / 2 - 0.14 - Math.floor(index / 3) * 0.24;
        const size = seededRange(seed, index, 0.11, 0.16);
        const tone =
          index === 1 ? accent : shade(PALETTE.linen, seededRange(seed, index + 40, -0.08, 0.04));
        return (
          <group
            key={index}
            position={[x, y, 0.021]}
            rotation={[0, 0, seededRange(seed, index + 20, -0.14, 0.14)]}
          >
            <Box
              size={[size, size * 0.82, 0.0016]}
              color={tone}
              finish="paintedTrim"
              castShadow={false}
            />
            {/* The bottom edge curls off the board — the cue that says paper. */}
            <Box
              size={[size, size * 0.2, 0.0016]}
              position={[0, -size * 0.48, 0.006]}
              rotation={[0.42, 0, 0]}
              color={shade(tone, 0.06)}
              finish="paintedTrim"
              castShadow={false}
            />
            {immersive ? (
              <>
                <Box
                  size={[size * 0.7, 0.005, 0.002]}
                  position={[0, size * 0.16, 0.003]}
                  color={shade(PALETTE.walnutDark, 0.3)}
                  finish="fabric"
                  castShadow={false}
                />
                <Box
                  size={[size * 0.5, 0.005, 0.002]}
                  position={[-size * 0.09, size * 0.03, 0.003]}
                  color={shade(PALETTE.walnutDark, 0.3)}
                  finish="fabric"
                  castShadow={false}
                />
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[0, size * 0.3, 0.006]}
                  radiusTop={0.006}
                  height={0.012}
                  segments={6}
                  color={PALETTE.brick}
                  finish="ceramic"
                  castShadow={false}
                />
                <Sphere
                  position={[0, size * 0.3, 0.013]}
                  radius={0.009}
                  segments={8}
                  color={PALETTE.brick}
                  finish="ceramic"
                  castShadow={false}
                />
              </>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/** Overall case height — the Kit needs it to keep the cornice off the ceiling. */
export const CLOCK_CASE = 0.84;

/**
 * Regulator clock: the instrument that actually governs a working room. A
 * glazed case with the dial at standing eye height and the bob hung low enough
 * in it to be read from the desk. The hands stand at whatever working hour
 * this room's seed says — nothing in the palace ticks.
 */
export function Regulator({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const width = 0.32;
  const dialY = CLOCK_CASE - 0.2;
  const dial = 0.102;
  const minutes = seededRange(seed, 121, 0, 60);
  const hour = 9 + Math.floor(seededRange(seed, 122, 0, 8));
  /* Both hands are drawn pointing at twelve, and clockwise is negative about z. */
  const hourTurn = -(((hour % 12) + minutes / 60) / 12) * Math.PI * 2;
  const minuteTurn = -(minutes / 60) * Math.PI * 2;
  return (
    <group>
      <Box
        size={[width, CLOCK_CASE, 0.024]}
        position={[0, CLOCK_CASE / 2, 0.012]}
        color={PALETTE.walnutDark}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[width + 0.07, 0.05, 0.155]}
        position={[0, CLOCK_CASE + 0.02, 0.07]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <>
          {/* Stiles, so the case reads as something glazed rather than as a
              board painted with a clock. */}
          {[-1, 1].map((side) => (
            <Box
              key={side}
              size={[0.03, CLOCK_CASE, 0.11]}
              position={[side * (width / 2 - 0.015), CLOCK_CASE / 2, 0.055]}
              color={PALETTE.walnut}
              finish="polishedTimber"
              castShadow={false}
            />
          ))}
          <Box
            size={[width + 0.05, 0.036, 0.135]}
            position={[0, -0.018, 0.06]}
            color={PALETTE.walnut}
            finish="polishedTimber"
          />
          {/* Pendulum: the rod, and the bob hung where the glass would show it. */}
          <Cylinder
            position={[0, dialY - 0.3, 0.05]}
            radiusTop={0.006}
            height={0.4}
            segments={6}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, dialY - 0.49, 0.052]}
            radiusTop={0.056}
            height={0.016}
            segments={14}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, dialY, 0.088]}
            radiusTop={dial + 0.022}
            height={0.03}
            segments={16}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, dialY, 0.106]}
        radiusTop={dial}
        height={0.012}
        segments={16}
        color={shade(PALETTE.linen, 0.05)}
        finish="ceramic"
        castShadow={false}
      />
      <group position={[0, dialY, 0.117]} rotation={[0, 0, hourTurn]}>
        <Box
          size={[0.013, dial * 0.62, 0.006]}
          position={[0, dial * 0.31, 0]}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
      </group>
      <group position={[0, dialY, 0.122]} rotation={[0, 0, minuteTurn]}>
        <Box
          size={[0.009, dial * 0.9, 0.005]}
          position={[0, dial * 0.45, 0]}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
      </group>
      {immersive
        ? [0, 1, 2, 3].map((quarter) => (
            <group
              key={quarter}
              position={[0, dialY, 0.114]}
              rotation={[0, 0, (quarter / 4) * Math.PI * 2]}
            >
              <Box
                size={[0.009, 0.024, 0.004]}
                position={[0, dial - 0.018, 0]}
                color={PALETTE.ebony}
                finish="iron"
                castShadow={false}
              />
            </group>
          ))
        : null}
    </group>
  );
}

/**
 * Peg rail and what hangs on it. A chamfered board, turned pegs, a coat with
 * the weight of its own skirt in it, and a hat with the brim flat to the wall.
 * What hangs by the door is the cheapest true thing a room can say about the
 * person who works in it.
 */
export function PegRail({
  width,
  seed,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  /* A peg roughly every 0.3m, so a rail that had to squeeze in beside a doorway
     gets two of them rather than three at half the spacing. */
  const count = Math.max(2, Math.min(detail === 'high' ? 3 : 2, Math.round(width / 0.3)));
  const step = width / (count + 1);
  const coatX = -width / 2 + step;
  const hatX = -width / 2 + step * count;
  /* The hat wants a rail long enough to hang clear of the coat; on a short one
     the coat has the board to itself. */
  const hatFits = width > 0.7;
  const cloth = seededPick(seed, 141, [
    PALETTE.wool,
    shade(PALETTE.wool, -0.22),
    shade(PALETTE.walnutDark, 0.16),
    shade(PALETTE.leather, -0.2),
  ]);
  return (
    <group>
      <Box
        size={[width, 0.13, 0.028]}
        position={[0, 0, 0.014]}
        color={PALETTE.oak}
        finish="timber"
      />
      {Array.from({ length: count }, (_, index) => (
        <Cylinder
          key={index}
          rotation={[Math.PI / 2, 0, 0]}
          position={[-width / 2 + step * (index + 1), -0.012, 0.07]}
          radiusTop={0.013}
          radiusBottom={0.019}
          height={0.09}
          segments={8}
          color={PALETTE.walnut}
          finish="polishedTimber"
          castShadow={false}
        />
      ))}
      {detail === 'high' ? (
        <>
          {/* Shoulders over the peg, then the skirt hanging out of them. */}
          <SoftBox
            size={[0.34, 0.23, 0.14]}
            radius={0.06}
            position={[coatX, -0.17, 0.1]}
            color={cloth}
            finish="fabric"
          />
          <SoftBox
            size={[0.31, 0.56, 0.12]}
            radius={0.05}
            position={[coatX + 0.012, -0.55, 0.092]}
            rotation={[0, 0, seededRange(seed, 142, -0.06, 0.06)]}
            color={shade(cloth, -0.08)}
            finish="fabric"
          />
          {hatFits ? (
            <>
              {/* Felt hat, brim against the board, crown swallowing the peg. */}
              <Cylinder
                rotation={[Math.PI / 2, 0, 0]}
                position={[hatX, -0.075, 0.05]}
                radiusTop={0.142}
                height={0.014}
                segments={14}
                color={shade(PALETTE.ebony, 0.12)}
                finish="fabric"
                castShadow={false}
              />
              <Cylinder
                rotation={[Math.PI / 2, 0, 0]}
                position={[hatX, -0.075, 0.1]}
                radiusTop={0.086}
                radiusBottom={0.096}
                height={0.086}
                segments={12}
                color={shade(PALETTE.ebony, 0.16)}
                finish="fabric"
              />
            </>
          ) : null}
          {immersive ? (
            <>
              {/* One sleeve swinging free of the rest, and the collar turned up. */}
              <SoftBox
                size={[0.1, 0.36, 0.1]}
                radius={0.04}
                position={[coatX - 0.15, -0.42, 0.102]}
                rotation={[0, 0, 0.16]}
                color={shade(cloth, 0.06)}
                finish="fabric"
                castShadow={false}
              />
              <Box
                size={[0.2, 0.05, 0.09]}
                position={[coatX, -0.06, 0.1]}
                color={shade(cloth, 0.12)}
                finish="fabric"
                castShadow={false}
              />
            </>
          ) : null}
        </>
      ) : (
        <SoftBox
          size={[0.32, 0.68, 0.13]}
          radius={0.06}
          position={[coatX, -0.4, 0.096]}
          color={cloth}
          finish="fabric"
        />
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */

/**
 * The gasolier over the desk.
 *
 * The study is the busiest kit in the house below the picture rail — 381 meshes
 * — and one of the emptiest above it: 20 over 1.7 m and nothing at all over
 * 2.3. It also had no rug, so the floor was a bare plane the eye crossed in one
 * jump. Both of those are the same defect seen twice: the room was a band of
 * detail at desk height with nothing to place it in depth against.
 *
 * A three-arm gasolier with green glass shades is what a room of ledgers and a
 * regulator clock hangs, it is read from underneath — which is the only angle a
 * ceiling fitting is ever seen from — and its arms break the silhouette so it
 * does not read as one lump. The shades glow; see `KitLight`.
 */
export function Gasolier({
  mount,
  detail,
}: {
  mount: { ceiling: number; drop: number; y: number };
  detail: RoomDetail;
}) {
  const head = mount.y;
  const arms = detail === 'high' ? 3 : 2;
  const glass = shade(PALETTE.foliageDeep, 0.28);
  return (
    <group>
      <Cylinder
        position={[0, mount.ceiling - 0.026, 0]}
        radiusTop={0.088}
        radiusBottom={0.062}
        height={0.052}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, head + mount.drop / 2, 0]}
        radiusTop={0.014}
        height={mount.drop}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Central boss the arms spring from, and the finial under it. */}
      <Sphere
        position={[0, head, 0]}
        radius={0.062}
        segments={12}
        scale={[1, 0.82, 1]}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, head - 0.076, 0]}
        radiusTop={0.03}
        radiusBottom={0.012}
        height={0.06}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {Array.from({ length: arms }, (_, index) => {
        const angle = (index * Math.PI * 2) / arms;
        const reach = 0.2;
        return (
          <group key={index} rotation={[0, angle, 0]}>
            {/* One raked arm rather than a scrolled one: a curve here would be a
                lathe per arm, and at this size the rake reads the same. */}
            <Cylinder
              position={[reach / 2, head + 0.026, 0]}
              rotation={[0, 0, Math.PI / 2 - 0.26]}
              radiusTop={0.011}
              height={reach + 0.06}
              segments={6}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            <group position={[reach, head + 0.056, 0]}>
              <Cylinder
                position={[0, -0.034, 0]}
                radiusTop={0.028}
                radiusBottom={0.022}
                height={0.05}
                segments={8}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              <Cylinder
                position={[0, -0.096, 0]}
                radiusTop={0.036}
                radiusBottom={0.086}
                height={0.086}
                segments={12}
                color={glass}
                finish="glass"
                opacity={0.72}
                depthWrite={false}
                castShadow={false}
              />
              <Cylinder
                position={[0, -0.136, 0]}
                radiusTop={0.078}
                height={0.012}
                segments={12}
                color={PALETTE.lampWarm}
                emissive={PALETTE.lampWarm}
                emissiveIntensity={1.7}
                finish="ceramic"
                castShadow={false}
              />
            </group>
          </group>
        );
      })}
    </group>
  );
}
