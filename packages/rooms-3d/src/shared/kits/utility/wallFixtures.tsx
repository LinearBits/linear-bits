import { PALETTE, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, unitTorus } from '../../primitives';
import type { RoomDetail } from '../../types';
import { ENAMEL, PAPER } from './linensAndConstants';

/**
 * Where the pegs land on a rail of a given width.
 *
 * Shared by the rail and by everything hung off it, so an apron hangs FROM a
 * peg rather than near one on a rail that turned out to be a different length.
 */
export function pegX(width: number, index: number, count: number): number {
  const span = width - 0.22;
  return count <= 1 ? 0 : -span / 2 + (span / (count - 1)) * index;
}

/** Three pegs carries an apron and a board with one left over, which is what
 *  makes a rail read as in use rather than as a decoration. */
export function pegCount(detail: RoomDetail): number {
  return detail === 'low' ? 2 : 3;
}

/**
 * Peg rail: a board with a moulded cap and turned pegs.
 *
 * The horse, the folding table and the ironing board are all under a metre
 * tall, and above them the wall ran to the cornice with nothing on it — the
 * band a walker at 1.52 m spends most of their time looking straight at. A peg
 * rail is what a working room puts there, and it pays for itself twice by
 * giving the apron somewhere to live.
 */
export function PegRail({ width, detail }: { width: number; detail: RoomDetail }) {
  const pegs = pegCount(detail);
  return (
    <group>
      <Box size={[width, 0.15, 0.024]} color={PALETTE.oakLight} finish="polishedTimber" />
      {/* Cap proud of the board on its top and its face, so the rail catches an
          edge of light rather than dying flat into the tile behind it. */}
      <Box
        size={[width, 0.028, 0.05]}
        position={[0, 0.089, 0.014]}
        color={shade(PALETTE.oakLight, 0.12)}
        finish="polishedTimber"
        castShadow={false}
      />
      {Array.from({ length: pegs }, (_, index) => (
        <group key={index} position={[pegX(width, index, pegs), -0.014, 0]}>
          <Cylinder
            position={[0, 0, 0.056]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.012}
            radiusBottom={0.019}
            height={0.1}
            segments={8}
            color={PALETTE.oak}
            finish="polishedTimber"
            castShadow={false}
          />
          {detail === 'high' ? (
            <Sphere
              position={[0, 0, 0.112]}
              radius={0.019}
              segments={8}
              color={shade(PALETTE.oak, 0.1)}
              finish="polishedTimber"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
    </group>
  );
}

/**
 * A pinafore left on a peg: neck loop, bib, waistband, skirt and two ties.
 *
 * The ties are cut to different lengths because nobody straightens them before
 * hanging it up, and that one asymmetry is most of what says somebody works in
 * this room.
 */
export function Apron({ color, detail }: { color: string; detail: RoomDetail }) {
  const band = shade(color, -0.16);
  return (
    <group>
      {detail === 'high' ? (
        <Box
          size={[0.028, 0.13, 0.012]}
          position={[0, -0.062, 0.006]}
          rotation={[0, 0, 0.14]}
          color={band}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      <Box size={[0.2, 0.26, 0.014]} position={[0, -0.25, -0.004]} color={color} finish="fabric" />
      {detail === 'high' ? (
        <Box
          size={[0.29, 0.045, 0.02]}
          position={[0, -0.396, -0.002]}
          color={band}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      <Box
        size={[0.33, 0.34, 0.016]}
        position={[0.008, -0.585, -0.012]}
        color={shade(color, 0.06)}
        finish="fabric"
      />
      {detail === 'high'
        ? [-1, 1].map((sx) => (
            <Box
              key={sx}
              size={[0.024, sx < 0 ? 0.19 : 0.27, 0.01]}
              position={[sx * 0.16, -0.4 - (sx < 0 ? 0.095 : 0.135), 0.004]}
              rotation={[0, 0, sx * -0.16]}
              color={band}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/**
 * A washboard on the far peg: two stiles, a crown to hang it by, the ribbed
 * zinc field between them, and the soap ledge at the foot with the bar still on
 * it, worn down to a curve.
 *
 * It hangs rather than stands because the tub it belongs in went away with the
 * machines — and hung is what puts it at 1.2 m, close enough that the ribs are
 * worth walking up to.
 */
export function Washboard({ detail, immersive }: { detail: RoomDetail; immersive: boolean }) {
  const timber = PALETTE.walnut;
  const width = 0.28;
  const ribs = 4;
  const fieldTop = -0.12;
  const fieldHeight = 0.25;
  return (
    <group>
      <Box size={[width, 0.075, 0.026]} position={[0, -0.052, 0]} color={timber} finish="timber" />
      {[-1, 1].map((sx) => (
        <Box
          key={sx}
          size={[0.03, 0.4, 0.028]}
          position={[sx * (width / 2 - 0.015), -0.27, 0]}
          color={shade(timber, 0.08)}
          finish="timber"
          castShadow={false}
        />
      ))}
      <Box
        size={[width - 0.06, fieldHeight, 0.014]}
        position={[0, fieldTop - fieldHeight / 2, 0.004]}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      {immersive
        ? Array.from({ length: ribs }, (_, index) => (
            <Cylinder
              key={index}
              position={[0, fieldTop - 0.03 - (index * (fieldHeight - 0.06)) / (ribs - 1), 0.014]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.008}
              height={width - 0.07}
              segments={6}
              color={shade(PALETTE.steel, 0.12)}
              finish="iron"
              castShadow={false}
            />
          ))
        : null}
      <Box
        size={[width, 0.05, 0.055]}
        position={[0, -0.44, 0.02]}
        color={timber}
        finish="timber"
        castShadow={false}
      />
      {detail === 'high' ? (
        <SoftBox
          size={[0.085, 0.032, 0.05]}
          radius={0.014}
          smoothness={2}
          position={[-0.028, -0.399, 0.026]}
          color={shade(PALETTE.render, 0.18)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Enamel fuse board: back box, hinged cover, brass switch dollies, conduit. */
export function FuseBoard({ detail, immersive }: { detail: RoomDetail; immersive: boolean }) {
  const switches = detail === 'low' ? 3 : 5;
  const enamel = shade(PALETTE.iron, 0.26);
  return (
    <group>
      <Box size={[0.52, 0.3, 0.09]} color={enamel} finish="paintedTrim" />
      <Box
        size={[0.48, 0.26, 0.02]}
        position={[0, 0, 0.052]}
        color={shade(enamel, 0.1)}
        finish="paintedTrim"
        castShadow={false}
      />
      <Box
        size={[0.44, 0.09, 0.016]}
        position={[0, -0.045, 0.064]}
        color={PALETTE.ebony}
        finish="paintedTrim"
        castShadow={false}
      />
      {Array.from({ length: switches }, (_, index) => {
        const x = -0.18 + (index * 0.36) / Math.max(1, switches - 1);
        const up = index % 2 === 0;
        return (
          <group key={index} position={[x, 0.045, 0.062]}>
            <Cylinder
              position={[0, 0, 0.008]}
              rotation={[Math.PI / 2, 0, 0]}
              radiusTop={0.017}
              height={0.014}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[0.016, 0.045, 0.018]}
              position={[0, up ? 0.02 : -0.018, 0.018]}
              rotation={[up ? 0.35 : -0.35, 0, 0]}
              color={index % 3 === 0 ? PALETTE.ember : PALETTE.trim}
              finish="paintedTrim"
              castShadow={false}
            />
          </group>
        );
      })}
      {detail === 'high' ? (
        <>
          <Box
            size={[0.2, 0.045, 0.012]}
            position={[0, 0.115, 0.062]}
            color={PAPER}
            finish="fabric"
            castShadow={false}
          />
          {immersive ? (
            <Box
              size={[0.15, 0.008, 0.006]}
              position={[0, 0.115, 0.069]}
              color={shade(PALETTE.iron, -0.1)}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
          {[-1, 1].map((sy) => (
            <Box
              key={`hinge-${sy}`}
              size={[0.03, 0.026, 0.02]}
              position={[-0.245, sy * 0.09, 0.05]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ))}
        </>
      ) : null}
      <Cylinder
        position={[0.2, 0.42, 0.02]}
        radiusTop={0.018}
        height={0.55}
        segments={8}
        color={shade(PALETTE.steel, -0.2)}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0.2, 0.17, 0.02]}
        radiusTop={0.026}
        radiusBottom={0.023}
        height={0.05}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Box
          size={[0.05, 0.016, 0.05]}
          position={[0.2, 0.6, 0.014]}
          color={shade(PALETTE.iron, 0.1)}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * The gas meter and its rising main: a tinned case on a stained bearer, the
 * index plate across its face, and a copper riser off the skirting through a
 * brass cock into the inlet union.
 *
 * A service is the honest thing to hang on the one wall the kit only ever
 * dressed at floor level — a utility room is where the house's pipework comes
 * indoors. The riser is what earns it: it draws a line from the skirting to
 * chest height, so the wall has something on it at every height a walker looks.
 */
export function GasMeter({
  drop,
  detail,
  immersive,
}: {
  drop: number;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const copper = shade(PALETTE.brassDark, -0.1);
  const tin = shade(PALETTE.iron, 0.14);
  const inletX = -0.13;
  // Pipes run this close to the wall so the drying horse and the ironing board,
  // which stand 0.13 out from it, always pass in front of them.
  const pipeZ = 0.075;
  const unionFoot = -0.185;
  return (
    <group>
      <Box
        size={[0.46, 0.4, 0.03]}
        position={[0, 0, 0.015]}
        color={PALETTE.walnut}
        finish="timber"
      />
      <SoftBox
        size={[0.36, 0.28, 0.16]}
        radius={0.02}
        smoothness={2}
        position={[0, 0.012, 0.11]}
        color={tin}
        finish="iron"
      />
      {detail === 'high' ? (
        <Box
          size={[0.25, 0.13, 0.012]}
          position={[0, 0.05, 0.186]}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Box
        size={[0.21, 0.09, 0.012]}
        position={[0, 0.05, 0.192]}
        color={PALETTE.ebony}
        finish="glass"
        castShadow={false}
      />
      {immersive
        ? [-0.055, 0, 0.055].map((dx) => (
            <Box
              key={dx}
              size={[0.045, 0.05, 0.008]}
              position={[dx, 0.05, 0.199]}
              color={PAPER}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}

      {/* Inlet and outlet unions, tucked up under the case where the pipes take
          their turn into the wall. */}
      <Cylinder
        position={[inletX, -0.15, pipeZ]}
        radiusTop={0.026}
        radiusBottom={0.03}
        height={0.07}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[-inletX, -0.15, pipeZ]}
            radiusTop={0.026}
            radiusBottom={0.03}
            height={0.07}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[-inletX, unionFoot, pipeZ / 2]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.021}
            height={pipeZ}
            segments={8}
            color={copper}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}

      <Cylinder
        position={[inletX, (unionFoot - drop) / 2, pipeZ]}
        radiusTop={0.021}
        height={drop + unionFoot}
        segments={8}
        color={copper}
        finish="brass"
        castShadow={false}
      />
      <Sphere
        position={[inletX, -drop, pipeZ]}
        radius={0.028}
        segments={8}
        color={copper}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[inletX, -drop, pipeZ / 2]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.021}
        height={pipeZ}
        segments={8}
        color={copper}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[inletX, -0.42, pipeZ]}
            radiusTop={0.036}
            radiusBottom={0.032}
            height={0.08}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          {/* Lever across the cock, left square to the pipe: the gas is on. */}
          <Box
            size={[0.11, 0.018, 0.028]}
            position={[inletX, -0.42, pipeZ + 0.043]}
            rotation={[0, 0, 0.28]}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}
      {immersive ? (
        <Sphere
          position={[inletX + 0.03, unionFoot - 0.03, pipeZ + 0.02]}
          radius={0.013}
          segments={6}
          scale={[1, 0.6, 1]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Enamel bulkhead lamp behind a wire guard — the room's single light. */
export function BulkheadLamp({ cast, detail }: { cast: boolean; detail: RoomDetail }) {
  return (
    <group>
      <Box size={[0.17, 0.17, 0.06]} color={PALETTE.iron} finish="iron" castShadow={false} />
      <Cylinder
        position={[0, 0, 0.05]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.15}
        radiusBottom={0.12}
        height={0.04}
        segments={14}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0, 0.13]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.12}
        radiusBottom={0.15}
        height={0.14}
        segments={14}
        color={ENAMEL}
        finish="ceramic"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.7}
      />
      <Sphere
        position={[0, 0, 0.11]}
        radius={0.07}
        segments={10}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2}
        finish="ceramic"
        castShadow={false}
      />
      <mesh
        scale={0.1}
        geometry={unitTorus(0.008 / 0.1, 5, 14)}
        position={[0, 0, 0.215]}
        castShadow={false}
      >
        <Surface color={shade(PALETTE.iron, 0.14)} finish="iron" />
      </mesh>
      {detail === 'high'
        ? [0, 1, 2].map((index) => (
            <Box
              key={index}
              size={[0.013, 0.26, 0.013]}
              position={[0, 0, 0.212]}
              rotation={[0, 0, (index * Math.PI) / 3]}
              color={shade(PALETTE.iron, 0.14)}
              finish="iron"
              castShadow={false}
            />
          ))
        : null}
      {cast ? (
        <pointLight
          position={[0, 0, 0.3]}
          color={PALETTE.lampWarm}
          intensity={1.3}
          distance={3.8}
          decay={2}
        />
      ) : null}
    </group>
  );
}
