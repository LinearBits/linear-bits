import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, type Vec3, unitTorus } from '../../primitives';
import type { RoomDetail } from '../../types';
import { ENAMEL, CHROME, DrapedCloth, FoldedCloth } from './linensAndConstants';

/** Trestle-legged folding table stacked with folded linen. */
export function FoldingTable({
  width,
  accent,
  seed,
  detail,
}: {
  width: number;
  accent: string;
  seed: string;
  detail: RoomDetail;
}) {
  const height = 0.76;
  const depth = 0.52;
  const stacks = detail === 'low' ? 1 : 2;
  const perStack = detail === 'low' ? 2 : 4;
  return (
    <group>
      <SoftBox
        size={[width, 0.038, depth]}
        radius={0.012}
        smoothness={2}
        position={[0, height, 0]}
        color={PALETTE.oakPale}
        finish="polishedTimber"
      />
      <Box
        size={[width - 0.08, 0.05, 0.05]}
        position={[0, height - 0.042, -depth / 2 + 0.06]}
        color={shade(PALETTE.oakPale, -0.16)}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[width - 0.08, 0.04, 0.04]}
        position={[0, height - 0.038, depth / 2 - 0.05]}
        color={shade(PALETTE.oakPale, -0.16)}
        finish="timber"
        castShadow={false}
      />
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * (width / 2 - 0.16), 0, 0]}>
          <Box
            size={[0.05, height, 0.05]}
            position={[0, height / 2, -0.14]}
            rotation={[-0.22, 0, 0]}
            color={PALETTE.walnut}
            finish="timber"
          />
          <Box
            size={[0.05, height, 0.05]}
            position={[0, height / 2, 0.14]}
            rotation={[0.22, 0, 0]}
            color={PALETTE.walnut}
            finish="timber"
          />
          <Box
            size={[0.04, 0.04, 0.32]}
            position={[0, height * 0.4, 0]}
            color={shade(PALETTE.walnut, -0.12)}
            finish="timber"
            castShadow={false}
          />
        </group>
      ))}
      {detail === 'high' ? (
        <Cylinder
          position={[0, height * 0.4, 0]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.016}
          height={width - 0.34}
          segments={8}
          color={shade(PALETTE.walnut, -0.18)}
          finish="timber"
          castShadow={false}
        />
      ) : null}
      {Array.from({ length: stacks }, (_, stack) => (
        <group
          key={stack}
          position={[
            (stack - (stacks - 1) / 2) * Math.min(0.44, width / 2),
            height + 0.019,
            seededRange(seed, stack, -0.05, 0.05),
          ]}
        >
          {Array.from({ length: perStack }, (_, index) => (
            <FoldedCloth
              key={index}
              position={[
                seededRange(seed, stack * 5 + index, -0.018, 0.018),
                0.026 + index * 0.05,
                seededRange(seed, stack * 5 + index + 31, -0.014, 0.014),
              ]}
              rotation={[0, seededRange(seed, stack * 5 + index + 2, -0.11, 0.11), 0]}
              width={0.3}
              depth={0.23}
              height={0.048}
              color={index === 1 ? shade(accent, 0.18) : shade(PALETTE.linen, index * -0.045)}
              detail={detail}
            />
          ))}
        </group>
      ))}
    </group>
  );
}

/** Woven laundry basket, heaped with linen and a cloth spilling over the rim. */
export function LaundryBasket({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const weave = shade(PALETTE.oakPale, -0.04);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Cylinder
        position={[0, 0.22, 0]}
        radiusTop={0.25}
        radiusBottom={0.2}
        height={0.44}
        segments={14}
        color={weave}
        finish="fabric"
      />
      <Cylinder
        position={[0, 0.012, 0]}
        radiusTop={0.205}
        radiusBottom={0.195}
        height={0.025}
        segments={14}
        color={shade(weave, -0.26)}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high'
        ? [0.08, 0.22, 0.36].map((y) => (
            <Cylinder
              key={y}
              position={[0, y, 0]}
              radiusTop={0.253}
              radiusBottom={0.248}
              height={0.03}
              segments={14}
              color={shade(weave, -0.16)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
      <mesh
        scale={0.25}
        geometry={unitTorus(0.022 / 0.25, 6, 18)}
        position={[0, 0.44, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow
        receiveShadow
      >
        <Surface color={shade(weave, -0.24)} finish="fabric" />
      </mesh>
      {detail === 'high'
        ? [-1, 1].map((sx) => (
            <Box
              key={`lug-${sx}`}
              size={[0.05, 0.045, 0.03]}
              position={[sx * 0.245, 0.36, 0]}
              color={shade(weave, -0.3)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
      <Sphere
        position={[0, 0.45, 0]}
        radius={0.2}
        segments={12}
        scale={[1, 0.5, 1]}
        color={PALETTE.linen}
        finish="fabric"
      />
      {detail === 'high' ? (
        <>
          <Sphere
            position={[0.08, 0.52, -0.04]}
            radius={0.11}
            segments={10}
            scale={[1, 0.6, 1]}
            color={shade(PALETTE.linen, -0.1)}
            finish="fabric"
          />
          <group position={[-0.12, 0.44, 0.14]} rotation={[0, 0.5, 0]}>
            <DrapedCloth
              width={0.16}
              drop={0.2}
              color={shade(PALETTE.linen, -0.14)}
              lean={0.16}
              sag={0.12}
              rail={0.026}
              detail={detail}
            />
          </group>
        </>
      ) : null}
    </group>
  );
}

/** A-frame clothes horse hung with draped cloths. */
export function DryingRack({
  width,
  seed,
  accent,
  detail,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
}) {
  const height = 1.04;
  const rails = detail === 'low' ? 2 : 4;
  const cloths = detail === 'low' ? 2 : 4;
  const splay = 0.14;
  const railY = (index: number) =>
    height - 0.05 - index * ((height - 0.22) / Math.max(1, rails - 1));
  const railZ = (sz: number, y: number) => sz * (0.16 - (y - height / 2) * Math.sin(splay));

  return (
    <group>
      {[-1, 1].map((sz) => (
        <group key={sz}>
          {[-1, 1].map((sx) => (
            <group key={sx}>
              <Box
                size={[0.04, height, 0.04]}
                position={[sx * (width / 2 - 0.03), height / 2, sz * 0.16]}
                rotation={[sz * -splay, 0, 0]}
                color={PALETTE.oakLight}
                finish="timber"
              />
              {detail === 'high' ? (
                <Box
                  size={[0.055, 0.02, 0.06]}
                  position={[
                    sx * (width / 2 - 0.03),
                    0.01,
                    sz * (0.16 + (height / 2) * Math.sin(splay)),
                  ]}
                  color={shade(PALETTE.oakLight, -0.26)}
                  finish="timber"
                  castShadow={false}
                />
              ) : null}
            </group>
          ))}
          {Array.from({ length: rails }, (_, index) => {
            const y = railY(index);
            return (
              <Cylinder
                key={index}
                position={[0, y, railZ(sz, y)]}
                rotation={[0, 0, Math.PI / 2]}
                radiusTop={0.013}
                height={width - 0.06}
                segments={8}
                color={shade(PALETTE.oakLight, -0.08)}
                finish="timber"
                castShadow={false}
              />
            );
          })}
        </group>
      ))}
      {Array.from({ length: cloths }, (_, index) => {
        const sz = index % 2 === 0 ? 1 : -1;
        const railIndex = index % 2 === 0 ? 0 : Math.min(1, rails - 1);
        const y = railY(railIndex);
        const span = Math.min(0.3, (width - 0.14) / Math.max(1, cloths / 2 + 0.2));
        const lane = Math.floor(index / 2);
        const lanes = Math.max(1, Math.ceil(cloths / 2));
        const x = -width / 2 + 0.08 + ((lane + 0.5) * (width - 0.16)) / lanes;
        return (
          <group key={index} position={[x, y, railZ(sz, y)]}>
            <DrapedCloth
              width={span}
              drop={seededRange(seed, index * 16, 0.34, 0.56)}
              color={
                index === 1
                  ? shade(accent, 0.14)
                  : shade(PALETTE.linen, seededRange(seed, index * 16 + 1, -0.14, 0.06))
              }
              lean={seededRange(seed, index * 16 + 2, 0.05, 0.11)}
              sag={seededRange(seed, index * 16 + 3, -0.07, 0.07)}
              detail={detail}
            />
          </group>
        );
      })}
    </group>
  );
}

/** Ironing board under a linen cover, with the iron standing on its heel. */
export function IroningBoard({
  length,
  accent,
  detail,
}: {
  length: number;
  accent: string;
  detail: RoomDetail;
}) {
  const height = 0.82;
  const width = 0.34;
  const cover = shade(PALETTE.linen, 0.03);
  return (
    <group>
      <SoftBox
        size={[length, 0.035, width]}
        radius={0.014}
        smoothness={2}
        position={[0, height, 0]}
        color={cover}
        finish="fabric"
      />
      <Cylinder
        position={[-length / 2, height, 0]}
        radiusTop={width / 2}
        height={0.035}
        segments={14}
        color={cover}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[length * 0.98, 0.014, width + 0.014]}
            position={[0, height - 0.02, 0]}
            color={shade(cover, -0.2)}
            finish="fabric"
            castShadow={false}
          />
          <Cylinder
            position={[-length / 2, height - 0.02, 0]}
            radiusTop={width / 2 + 0.007}
            height={0.014}
            segments={14}
            color={shade(cover, -0.2)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
      <Box
        size={[length * 0.86, 0.02, width - 0.06]}
        position={[0, height - 0.032, 0]}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Box
            key={`leg-${sx}-${sz}`}
            size={[0.035, height, 0.035]}
            position={[sx * length * 0.16, height / 2 - 0.008, sz * (width / 2 - 0.06)]}
            rotation={[0, 0, sx * -0.22]}
            color={sx < 0 ? PALETTE.steel : shade(PALETTE.steel, -0.1)}
            finish="iron"
          />
        )),
      )}
      <Cylinder
        position={[0, height * 0.48, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.012}
        height={width - 0.1}
        segments={8}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />

      {/* The iron: pointed soleplate, body, arched handle, heel rest, dial. */}
      <group position={[length / 2 - 0.2, height + 0.026, 0]} rotation={[0, 0.18, 0]}>
        <Box
          size={[0.16, 0.016, 0.1]}
          position={[0, 0, 0]}
          color={shade(CHROME, 0.1)}
          finish="iron"
          castShadow={false}
        />
        <Box
          size={[0.07, 0.016, 0.07]}
          position={[0.1, 0, 0]}
          rotation={[0, Math.PI / 4, 0]}
          color={shade(CHROME, 0.1)}
          finish="iron"
          castShadow={false}
        />
        <SoftBox
          size={[0.16, 0.055, 0.086]}
          radius={0.02}
          smoothness={2}
          position={[-0.005, 0.04, 0]}
          color={accent}
          finish="paintedTrim"
        />
        {detail === 'high' ? (
          <>
            {[-1, 1].map((sx) => (
              <Box
                key={`post-${sx}`}
                size={[0.02, 0.045, 0.02]}
                position={[sx * 0.055, 0.09, 0]}
                color={shade(accent, -0.34)}
                finish="paintedTrim"
                castShadow={false}
              />
            ))}
            <SoftBox
              size={[0.15, 0.024, 0.03]}
              radius={0.011}
              smoothness={2}
              position={[0, 0.118, 0]}
              color={shade(accent, -0.34)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Cylinder
              position={[-0.075, 0.045, 0]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.02}
              height={0.016}
              segments={10}
              color={CHROME}
              finish="iron"
              castShadow={false}
            />
          </>
        ) : null}
        <Box
          size={[0.03, 0.06, 0.07]}
          position={[-0.086, 0.03, 0]}
          rotation={[0, 0, -0.2]}
          color={shade(PALETTE.iron, 0.1)}
          finish="iron"
          castShadow={false}
        />
      </group>
    </group>
  );
}

/**
 * Tall broom cupboard: plinth, painted carcass, one frame-and-panel door with a
 * porcelain knob, and a mop and bucket parked beside it.
 *
 * This is what a utility room of this size has always been missing — it goes on
 * the length of wall the wider bay freed up beside the machines.
 */
export function BroomCupboard({
  accent,
  detail,
  immersive,
}: {
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const width = 0.54;
  const depth = 0.42;
  const height = 1.92;
  const carcase = shade(PALETTE.trim, -0.06);
  const face = depth / 2 + 0.016;

  return (
    <group>
      <Box
        size={[width - 0.03, 0.09, depth - 0.03]}
        position={[0, 0.045, 0]}
        color={shade(carcase, -0.3)}
        finish="paintedTrim"
      />
      <Box
        size={[width, height - 0.16, depth]}
        position={[0, 0.09 + (height - 0.16) / 2, 0]}
        color={carcase}
        finish="paintedTrim"
      />
      <Box
        size={[width + 0.04, 0.05, depth + 0.04]}
        position={[0, height - 0.045, 0]}
        color={shade(carcase, -0.14)}
        finish="paintedTrim"
        castShadow={false}
      />
      <Box
        size={[width + 0.06, 0.022, depth + 0.06]}
        position={[0, height - 0.006, 0]}
        color={shade(carcase, 0.08)}
        finish="paintedTrim"
        castShadow={false}
      />

      {/* The door: a slab, two stiles, three rails and a sunk field. */}
      <group position={[0, 0, face]}>
        <Box
          size={[width - 0.03, height - 0.24, 0.026]}
          position={[0, 0.11 + (height - 0.24) / 2, 0]}
          color={shade(carcase, -0.1)}
          finish="paintedTrim"
        />
        {[-1, 1].map((sx) => (
          <Box
            key={`stile-${sx}`}
            size={[0.075, height - 0.26, 0.016]}
            position={[sx * (width / 2 - 0.055), 0.12 + (height - 0.26) / 2, 0.02]}
            color={shade(carcase, 0.06)}
            finish="paintedTrim"
            castShadow={false}
          />
        ))}
        {[0.22, 1.02, 1.78].map((y) => (
          <Box
            key={`rail-${y}`}
            size={[width - 0.18, 0.1, 0.016]}
            position={[0, y, 0.02]}
            color={shade(carcase, 0.06)}
            finish="paintedTrim"
            castShadow={false}
          />
        ))}
        {detail === 'high' ? (
          <>
            <Box
              size={[width - 0.24, 0.66, 0.012]}
              position={[0, 0.62, 0.016]}
              color={shade(carcase, 0.14)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[width - 0.24, 0.62, 0.012]}
              position={[0, 1.4, 0.016]}
              color={shade(carcase, 0.14)}
              finish="paintedTrim"
              castShadow={false}
            />
          </>
        ) : null}
        <Cylinder
          position={[width / 2 - 0.1, 1.06, 0.03]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={0.016}
          height={0.03}
          segments={8}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        <Sphere
          position={[width / 2 - 0.1, 1.06, 0.056]}
          radius={0.026}
          segments={8}
          color={ENAMEL}
          finish="ceramic"
          castShadow={false}
        />
        {immersive ? (
          <Box
            size={[0.014, 0.026, 0.006]}
            position={[width / 2 - 0.1, 0.99, 0.032]}
            color={PALETTE.ebony}
            finish="brass"
            castShadow={false}
          />
        ) : null}
      </group>

      {/* Wicker box and folded linen on the cornice — all inside the cupboard's
          own footprint, so its half-width stays the only number the wall
          allocation has to reason about. */}
      {detail === 'high' ? (
        <>
          <Box
            size={[width - 0.1, 0.16, depth - 0.12]}
            position={[0, height + 0.086, -0.01]}
            color={shade(PALETTE.oakPale, -0.06)}
            finish="fabric"
          />
          <Box
            size={[width - 0.06, 0.026, depth - 0.08]}
            position={[0, height + 0.176, -0.01]}
            color={shade(PALETTE.oakPale, -0.2)}
            finish="fabric"
            castShadow={false}
          />
          <FoldedCloth
            position={[0.02, height + 0.213, -0.01]}
            width={width - 0.16}
            depth={depth - 0.18}
            height={0.05}
            color={shade(accent, 0.24)}
            detail={detail}
          />
        </>
      ) : null}
    </group>
  );
}
