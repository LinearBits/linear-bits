import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';
import { PLINTH, CABINET, CARCASS_TONE, CabinetDoor, DrawerFront } from './cabinetry';
import { Pan } from './cookwareAndPrep';

/* ------------------------------------------------------------------ *
 * Range
 * ------------------------------------------------------------------ */

export function Range({
  width,
  ceiling,
  detail,
  immersive,
}: {
  width: number;
  ceiling: number;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const body = 0.9;
  const depth = 0.66;
  const doorW = width / 2 - 0.07;
  return (
    <group>
      <Box
        size={[width - 0.08, 0.1, depth - 0.07]}
        position={[0, 0.05, -0.02]}
        color={PALETTE.ebony}
        finish="iron"
      />
      <Box
        size={[width, body - 0.16, depth]}
        position={[0, 0.1 + (body - 0.16) / 2, 0]}
        color={PALETTE.iron}
        finish="iron"
      />

      {/* Two oven doors: cast frame, glass pane, chrome trim and a handle rail. */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (width / 4 + 0.008), 0.46, depth / 2 + 0.012]}>
          <SoftBox
            size={[doorW, 0.52, 0.028]}
            radius={0.01}
            color={shade(PALETTE.iron, 0.12)}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[doorW - 0.09, 0.23, 0.012]}
            position={[0, 0.07, 0.02]}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[doorW - 0.12, 0.2, 0.012]}
            position={[0, 0.07, 0.026]}
            color={PALETTE.ebony}
            finish="glass"
            castShadow={false}
          />
          {[-1, 1].map((post) => (
            <Box
              key={post}
              size={[0.022, 0.03, 0.05]}
              position={[post * (doorW / 2 - 0.055), -0.16, 0.038]}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
          ))}
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            position={[0, -0.16, 0.06]}
            radiusTop={0.017}
            height={doorW - 0.08}
            segments={8}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          {immersive ? (
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[side * -(doorW / 2 - 0.03), 0.2, 0.026]}
              radiusTop={0.012}
              height={0.03}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}

      {/* Control panel with dials. */}
      <Box
        size={[width - 0.06, 0.09, 0.02]}
        position={[0, body - 0.08, depth / 2 + 0.014]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <group key={`dial${side}`} position={[side * 0.11, body - 0.08, depth / 2 + 0.03]}>
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.03}
            height={0.02}
            segments={10}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[0.008, 0.024, 0.012]}
            position={[0, 0.012, 0.012]}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}

      {/* Hob: a steel plate, two lidded hotplates and two open burner rings. */}
      <Box
        size={[width + 0.05, 0.055, depth + 0.05]}
        position={[0, body - 0.0325, 0]}
        color={PALETTE.ebony}
        finish="iron"
      />
      <Box
        size={[width - 0.02, 0.014, depth - 0.06]}
        position={[0, body + 0.007, 0]}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <group key={`lid${side}`} position={[side * (width * 0.23), body + 0.014, -0.15]}>
          <Cylinder
            radiusTop={0.105}
            radiusBottom={0.11}
            height={0.022}
            segments={16}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.02, 0]}
            radiusTop={0.032}
            radiusBottom={0.05}
            height={0.03}
            segments={12}
            color={shade(PALETTE.steel, 0.14)}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            position={[0, 0.05, 0]}
            radiusTop={0.011}
            height={0.1}
            segments={8}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}
      {[-1, 1].map((side) => (
        <group key={`burner${side}`} position={[side * (width * 0.23), body + 0.014, 0.15]}>
          <Cylinder
            radiusTop={0.088}
            radiusBottom={0.082}
            height={0.016}
            segments={14}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.014, 0]}
            radiusTop={0.058}
            height={0.008}
            segments={12}
            color={shade(PALETTE.ebony, 0.16)}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}

      {/* Kettle: body, rolled rim, spout, strap handle and a lid knob. */}
      <group position={[-width * 0.23, body + 0.025, -0.15]}>
        <Cylinder
          position={[0, 0.062, 0]}
          radiusTop={0.076}
          radiusBottom={0.086}
          height={0.124}
          segments={14}
          color={PALETTE.steel}
          finish="iron"
        />
        <Cylinder
          position={[0, 0.128, 0]}
          radiusTop={0.079}
          radiusBottom={0.076}
          height={0.014}
          segments={14}
          color={shade(PALETTE.steel, 0.16)}
          finish="iron"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.146, 0]}
          radiusTop={0.042}
          height={0.022}
          segments={10}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        <Sphere
          position={[0, 0.166, 0]}
          radius={0.017}
          segments={8}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
        <Cylinder
          rotation={[0, 0, -1.05]}
          position={[0.093, 0.088, 0]}
          radiusTop={0.011}
          radiusBottom={0.023}
          height={0.11}
          segments={8}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        {[-1, 1].map((side) => (
          <Cylinder
            key={side}
            rotation={[0, 0, side * 0.75]}
            position={[side * 0.05, 0.16, 0]}
            radiusTop={0.008}
            height={0.075}
            segments={6}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
        ))}
        <Cylinder
          rotation={[0, 0, Math.PI / 2]}
          position={[0, 0.185, 0]}
          radiusTop={0.008}
          height={0.07}
          segments={6}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
      </group>

      {/* Splashback, tiled, then the mantel and hood over it. */}
      <Box
        size={[width + 0.16, 1.5, 0.03]}
        position={[0, body + 0.75, -depth / 2 - 0.01]}
        color={PALETTE.plasterCool}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high'
        ? Array.from({ length: immersive ? 16 : 8 }, (_, index) => {
            const columns = 4;
            const column = index % columns;
            const row = Math.floor(index / columns);
            return (
              <Box
                key={`tile${index}`}
                size={[(width + 0.1) / columns - 0.014, 0.24, 0.012]}
                position={[
                  -(width + 0.1) / 2 + ((width + 0.1) / columns) * (column + 0.5),
                  body + 0.22 + row * 0.26,
                  -depth / 2 + 0.012,
                ]}
                color={shade(PALETTE.plasterCool, row % 2 === column % 2 ? 0.05 : -0.05)}
                finish="ceramic"
                castShadow={false}
              />
            );
          })
        : null}

      <group position={[0, 1.62, -0.06]}>
        <Box
          size={[width + 0.12, 0.14, depth]}
          position={[0, 0.07, 0]}
          color={PALETTE.plaster}
          finish="plaster"
        />
        <Box
          size={[width + 0.12, 0.34, 0.1]}
          position={[0, -0.1, depth / 2 - 0.16]}
          rotation={[0.62, 0, 0]}
          color={PALETTE.plaster}
          finish="plaster"
        />
        {/* Mantel shelf on corbels. */}
        <Box
          size={[width + 0.2, 0.05, depth + 0.07]}
          position={[0, 0.16, 0]}
          color={PALETTE.oak}
          finish="polishedTimber"
        />
        <Box
          size={[width + 0.2, 0.022, depth + 0.09]}
          position={[0, 0.126, 0]}
          color={shade(PALETTE.oak, -0.22)}
          finish="polishedTimber"
          castShadow={false}
        />
        {[-1, 1].map((side) => (
          <Box
            key={`corbel${side}`}
            size={[0.06, 0.13, 0.16]}
            position={[side * (width / 2 + 0.02), 0.06, depth / 2 - 0.1]}
            rotation={[0.42, 0, 0]}
            color={PALETTE.oak}
            finish="timber"
            castShadow={false}
          />
        ))}
        <Box
          size={[0.44, Math.max(0.2, ceiling - 1.86), 0.36]}
          position={[0, 0.19 + Math.max(0.2, ceiling - 1.86) / 2, -0.1]}
          color={PALETTE.plaster}
          finish="plaster"
        />
        {detail === 'high' ? (
          /* The mantel was a scrubbed shelf at eye height with nothing on it.
             Tea and salt within reach of the hob, and the matches for the
             burners left out where they were last used. The whole group stands
             on the front third of the shelf, clear of the chimney breast. */
          <group position={[-width * 0.3, 0.185, 0.2]}>
            <Cylinder
              position={[0, 0.058, 0]}
              radiusTop={0.045}
              radiusBottom={0.047}
              height={0.116}
              segments={10}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0, 0.124, 0]}
              radiusTop={0.044}
              radiusBottom={0.048}
              height={0.016}
              segments={10}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0.112, 0.045, -0.025]}
              radiusTop={0.037}
              radiusBottom={0.039}
              height={0.09}
              segments={10}
              color={shade(PALETTE.brassDark, -0.14)}
              finish="brass"
              castShadow={false}
            />
            <SoftBox
              size={[0.076, 0.026, 0.05]}
              radius={0.005}
              position={[0.216, 0.013, 0.012]}
              rotation={[0, 0.42, 0]}
              color={PALETTE.leather}
              finish="fabric"
              castShadow={false}
            />
            {immersive ? (
              // One spent match, dropped beside the box rather than in it.
              <Cylinder
                rotation={[0, 0.9, Math.PI / 2]}
                position={[0.272, 0.0025, -0.028]}
                radiusTop={0.0025}
                height={0.042}
                segments={5}
                color={PALETTE.ebony}
                finish="timber"
                castShadow={false}
              />
            ) : null}
          </group>
        ) : null}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Larder press
 * ------------------------------------------------------------------ */

/**
 * The tall cupboard the range wall was always missing: a plinth, a carcass with
 * two panelled doors under a pair of drawers, a cornice, and — where the room
 * has the height for it — a crock and a couple of stacked pans on top.
 */
export function LarderPress({
  width,
  ceiling,
  seed,
  detail,
  immersive,
}: {
  width: number;
  ceiling: number;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const depth = 0.56;
  const height = Math.min(2.06, ceiling - 0.34);
  const cornice = 0.075;
  const carcassTop = height - cornice;
  const drawerH = 0.16;
  const drawerY = carcassTop - 0.05 - drawerH / 2;
  const doorTop = drawerY - drawerH / 2 - 0.016;
  const doorBottom = PLINTH + 0.014;
  const doorH = doorTop - doorBottom;
  const leaves = Math.max(2, Math.round(width / 0.56));
  const leaf = (width - 0.05) / leaves;
  const drawers = Math.max(2, Math.round(width / 0.6));
  const drawerW = (width - 0.06) / drawers;
  return (
    <group>
      <Box
        size={[width, PLINTH, depth - 0.08]}
        position={[0, PLINTH / 2, -0.04]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <Box
        size={[width, carcassTop - PLINTH, depth]}
        position={[0, PLINTH + (carcassTop - PLINTH) / 2, 0]}
        color={CARCASS_TONE}
        finish="paintedTrim"
      />
      {Array.from({ length: leaves }, (_, index) => (
        <group
          key={`leaf${index}`}
          position={[
            -width / 2 + 0.025 + leaf / 2 + index * leaf,
            doorBottom + doorH / 2,
            depth / 2,
          ]}
        >
          <CabinetDoor
            width={leaf - 0.03}
            height={doorH}
            hinge={index < leaves / 2 ? -1 : 1}
            immersive={immersive}
          />
        </group>
      ))}
      {Array.from({ length: drawers }, (_, index) => (
        <group
          key={`drawer${index}`}
          position={[-width / 2 + 0.03 + drawerW / 2 + index * drawerW, drawerY, depth / 2]}
        >
          <DrawerFront width={drawerW - 0.035} height={drawerH} />
        </group>
      ))}
      {/* Bench between the drawers and the doors, and the cornice over the lot. */}
      <Box
        size={[width + 0.03, 0.03, depth + 0.03]}
        position={[0, doorTop + 0.015, 0.015]}
        color={PALETTE.stoneLight}
        finish="stone"
        castShadow={false}
      />
      <Box
        size={[width + 0.06, cornice - 0.02, depth + 0.05]}
        position={[0, carcassTop + (cornice - 0.02) / 2, 0.025]}
        color={CABINET}
        finish="paintedTrim"
      />
      <Box
        size={[width + 0.1, 0.022, depth + 0.09]}
        position={[0, height - 0.011, 0.035]}
        color={shade(CABINET, 0.06)}
        finish="paintedTrim"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[-width * 0.26, height + 0.09, 0]}
            radiusTop={0.1}
            radiusBottom={0.115}
            height={0.18}
            segments={14}
            color={shade(PALETTE.oakPale, -0.24)}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[-width * 0.26, height + 0.185, 0]}
            radiusTop={0.088}
            radiusBottom={0.098}
            height={0.022}
            segments={14}
            color={shade(PALETTE.oakPale, -0.1)}
            finish="ceramic"
            castShadow={false}
          />
          {/* A pan is drawn hanging, its mouth at the origin — stand it on the
              cornice by lifting it by its own depth. */}
          <group position={[width * 0.24, height + 0.132, -0.02]}>
            <Pan radius={0.11} depth={0.11} copper seed={seed} salt={301} immersive={immersive} />
          </group>
          {immersive ? (
            <group position={[width * 0.24, height + 0.232, -0.02]}>
              <Pan
                radius={0.086}
                depth={0.088}
                copper={false}
                seed={seed}
                salt={307}
                immersive={immersive}
              />
            </group>
          ) : null}
        </>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Hanging cupboard
 * ------------------------------------------------------------------ */

/**
 * Salt cupboard, drawer and peg rail.
 *
 * Every wall in this room was busy at one height and bare at every other: jars
 * at head height with a metre of plaster under them, pans hung with nothing
 * beside them. This is the piece for the stretch the fitted runs cannot reach —
 * the last half-metre before a corner, or the wall on the far side of a
 * doorway. A carcass with one panelled door, a long drawer under it, and a peg
 * rail carrying the apron and a bunch of herbs put up to dry.
 *
 * It hangs rather than stands because the floor of a working kitchen is already
 * spoken for by the counter, the range and the table.
 */
export function HangingCupboard({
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
  const depth = 0.21;
  const box = 0.56; // door opening: tall enough for two shelves of jars
  const drawerH = detail === 'high' ? 0.13 : 0;
  /* Underside at 1.12 puts the drawer front at chest height and the door dead
     level with a walker's eye, and still leaves the cornice under a raised hand
     in a room whose ceiling may only be 2.42m. */
  const bottom = 1.12;
  const carcass = box + drawerH;
  const doorY = bottom + drawerH + box / 2;
  const pegY = bottom - 0.052; // rail tucked up under the base moulding, not floating below it

  return (
    <group>
      <Box
        size={[width, carcass, depth]}
        position={[0, bottom + carcass / 2, depth / 2]}
        color={CARCASS_TONE}
        finish="paintedTrim"
      />
      {/* Cornice over, base moulding under: what stops a hung box reading as a box. */}
      <Box
        size={[width + 0.05, 0.034, depth + 0.05]}
        position={[0, bottom + carcass + 0.017, depth / 2 + 0.025]}
        color={CABINET}
        finish="paintedTrim"
      />
      <Box
        size={[width + 0.034, 0.024, depth + 0.034]}
        position={[0, bottom - 0.012, depth / 2 + 0.017]}
        color={CABINET}
        finish="paintedTrim"
        castShadow={false}
      />
      <group position={[0, doorY, depth]}>
        <CabinetDoor width={width - 0.028} height={box - 0.028} hinge={1} immersive={immersive} />
      </group>
      {detail === 'high' ? (
        <group position={[0, bottom + drawerH / 2, depth]}>
          <DrawerFront width={width - 0.032} height={drawerH - 0.016} />
        </group>
      ) : null}

      {/* Peg rail screwed to the underside — the pegs are what the room is
          actually used through: the apron comes off here and goes back here. */}
      <Box
        size={[width + 0.012, 0.055, 0.028]}
        position={[0, pegY, 0.014]}
        color={PALETTE.oak}
        finish="polishedTimber"
        castShadow={false}
      />
      {Array.from({ length: detail === 'high' ? 2 : 1 }, (_, index) => (
        <Cylinder
          key={index}
          rotation={[Math.PI / 2, 0, 0]}
          position={[width * (index === 0 ? -0.26 : 0.28), pegY, 0.05]}
          radiusTop={0.011}
          radiusBottom={0.016}
          height={0.072}
          segments={6}
          color={PALETTE.oak}
          finish="polishedTimber"
          castShadow={false}
        />
      ))}

      {/* Apron over the left peg: bib folded down over the waist, skirt hanging
          below it, one tie left dangling. Its cloth is cut to the carcass, so
          a narrow cupboard does not end up wearing a wide apron that swallows
          the herbs on the next peg. */}
      <group
        position={[width * -0.26, pegY, 0.06]}
        rotation={[0, 0, seededRange(seed, 214, -0.05, 0.05)]}
      >
        <SoftBox
          size={[Math.min(0.29, width * 0.62), 0.36, 0.014]}
          radius={0.008}
          position={[0, -0.29, 0]}
          color={accent}
          finish="fabric"
          castShadow={false}
        />
        {detail === 'high' ? (
          <>
            <Box
              size={[Math.min(0.2, width * 0.44), 0.17, 0.012]}
              position={[0.006, -0.075, 0.006]}
              color={shade(accent, 0.12)}
              finish="fabric"
              castShadow={false}
            />
            <Box
              size={[0.018, 0.21, 0.008]}
              position={[Math.min(0.15, width * 0.32), -0.19, 0.004]}
              rotation={[0, 0, 0.22]}
              color={shade(accent, 0.12)}
              finish="fabric"
              castShadow={false}
            />
          </>
        ) : null}
      </group>

      {detail === 'high' ? (
        /* Herbs hung stems-up to dry: the bunch is widest at the leafy end. */
        <group position={[width * 0.28, pegY - 0.02, 0.055]}>
          <Cylinder
            position={[0, -0.13, 0]}
            radiusTop={0.021}
            radiusBottom={0.058}
            height={0.24}
            segments={8}
            color={PALETTE.foliageDeep}
            finish="fabric"
            castShadow={false}
          />
          <Cylinder
            position={[0, -0.014, 0]}
            radiusTop={0.014}
            radiusBottom={0.019}
            height={0.026}
            segments={6}
            color={PALETTE.linen}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}
