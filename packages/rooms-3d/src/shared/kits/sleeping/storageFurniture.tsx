import { PALETTE, seededRange, seededUnit, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';
import type { RoomDetail } from '../../types';
import { BED_TIMBER, Knob } from './bedAndNightstand';

/** Panelled wardrobe: plinth, carcass, stepped cornice and frame-and-panel doors. */
export function Wardrobe({
  width,
  seed,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const depth = 0.56;
  const doors = width > 0.82 ? 2 : 1;
  const doorWidth = (width - 0.05) / doors;
  const face = depth / 2 + 0.017;

  return (
    <group>
      <Box
        size={[width + 0.04, 0.11, depth + 0.04]}
        position={[0, 0.055, 0]}
        color={shade(BED_TIMBER, -0.24)}
        finish="timber"
      />
      <Box
        size={[width + 0.055, 0.028, depth + 0.055]}
        position={[0, 0.124, 0]}
        color={shade(BED_TIMBER, -0.08)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width, 1.68, depth]}
        position={[0, 0.97, 0]}
        color={shade(BED_TIMBER, -0.08)}
        finish="timber"
      />
      <Box
        size={[width + 0.04, 0.035, depth + 0.04]}
        position={[0, 1.828, 0]}
        color={shade(BED_TIMBER, 0.2)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width + 0.075, 0.09, depth + 0.075]}
        position={[0, 1.89, 0]}
        color={shade(BED_TIMBER, 0.1)}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.095, 0.026, depth + 0.095]}
        position={[0, 1.948, 0]}
        color={shade(BED_TIMBER, 0.22)}
        finish="polishedTimber"
        castShadow={false}
      />

      {Array.from({ length: doors }, (_, index) => {
        const x = -width / 2 + 0.025 + doorWidth * (index + 0.5);
        const inner = doorWidth - 0.196;
        const handleX =
          doors === 2
            ? index === 0
              ? doorWidth / 2 - 0.06
              : -doorWidth / 2 + 0.06
            : -doorWidth / 2 + 0.06;
        return (
          <group key={index} position={[x, 0, face]}>
            <Box
              size={[doorWidth - 0.018, 1.66, 0.03]}
              position={[0, 0.97, 0]}
              color={shade(BED_TIMBER, -0.14)}
              finish="timber"
            />
            {[-1, 1].map((sx) => (
              <Box
                key={`stile-${sx}`}
                size={[0.088, 1.66, 0.02]}
                position={[sx * (doorWidth / 2 - 0.053), 0.97, 0.024]}
                color={shade(BED_TIMBER, 0.06)}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
            {[
              { y: 0.2, height: 0.12 },
              { y: 1.0, height: 0.12 },
              { y: 1.74, height: 0.12 },
            ].map((rail) => (
              <Box
                key={rail.y}
                size={[inner, rail.height, 0.02]}
                position={[0, rail.y, 0.024]}
                color={shade(BED_TIMBER, 0.06)}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
            {detail === 'high' ? (
              <>
                <Box
                  size={[inner - 0.06, 0.6, 0.014]}
                  position={[0, 0.6, 0.019]}
                  color={shade(BED_TIMBER, 0.16)}
                  finish="polishedTimber"
                  castShadow={false}
                />
                <Box
                  size={[inner - 0.06, 0.54, 0.014]}
                  position={[0, 1.37, 0.019]}
                  color={shade(BED_TIMBER, 0.16)}
                  finish="polishedTimber"
                  castShadow={false}
                />
              </>
            ) : null}
            <Box
              size={[0.028, 0.11, 0.012]}
              position={[handleX, 1.0, 0.036]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Sphere
              position={[handleX, 1.03, 0.056]}
              radius={0.021}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {immersive ? (
              <Box
                size={[0.016, 0.03, 0.008]}
                position={[handleX, 0.95, 0.038]}
                color={PALETTE.ebony}
                finish="brass"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
      {detail === 'high' ? (
        <SoftBox
          size={[0.26, 0.13, 0.2]}
          radius={0.024}
          smoothness={2}
          position={[seededRange(seed, 3, -width * 0.24, width * 0.24), 2.026, 0]}
          rotation={[0, seededRange(seed, 5, -0.3, 0.3), 0]}
          color={PALETTE.leather}
          finish="fabric"
        />
      ) : null}
    </group>
  );
}

/** Chest of drawers: graduated fronts proud of the carcass, on bracket feet. */
export function ChestOfDrawers({
  width,
  accent,
  detail,
  immersive,
}: {
  width: number;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const depth = 0.46;
  const top = 0.885;
  const face = depth / 2 + 0.016;
  const count = detail === 'low' ? 2 : 3;

  const weights = count === 2 ? [0.92, 1.08] : [0.86, 1.0, 1.14];
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);
  const usable = 0.7 - 0.018 * (count + 1);
  let cursor = 0.85;
  const drawers = weights.map((weight) => {
    const height = (usable * weight) / totalWeight;
    const y = cursor - 0.018 - height / 2;
    cursor -= 0.018 + height;
    return { y, height };
  });

  return (
    <group>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`foot-${sx}-${sz}`}>
            <Box
              size={[0.1, 0.15, 0.1]}
              position={[sx * (width / 2 - 0.055), 0.075, sz * (depth / 2 - 0.055)]}
              color={shade(BED_TIMBER, -0.24)}
              finish="timber"
            />
            {detail === 'high' ? (
              <Box
                size={[0.09, 0.07, 0.03]}
                position={[sx * (width / 2 - 0.11), 0.115, sz * (depth / 2 - 0.02)]}
                rotation={[0, 0, sx * 0.4]}
                color={shade(BED_TIMBER, -0.3)}
                finish="timber"
                castShadow={false}
              />
            ) : null}
          </group>
        )),
      )}
      <Box
        size={[width, 0.7, depth]}
        position={[0, 0.5, 0]}
        color={shade(BED_TIMBER, -0.06)}
        finish="timber"
      />
      <SoftBox
        size={[width + 0.05, 0.035, depth + 0.05]}
        radius={0.01}
        smoothness={2}
        position={[0, 0.8675, 0]}
        color={shade(BED_TIMBER, 0.16)}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.055, 0.016, depth + 0.055]}
        position={[0, 0.842, 0]}
        color={shade(BED_TIMBER, 0.04)}
        finish="polishedTimber"
        castShadow={false}
      />

      {drawers.map((drawer) => (
        <group key={drawer.y}>
          <SoftBox
            size={[width - 0.03, drawer.height, 0.032]}
            radius={0.008}
            smoothness={2}
            position={[0, drawer.y, face]}
            color={shade(BED_TIMBER, 0.1)}
            finish="polishedTimber"
          />
          {[-1, 1].map((sx) => (
            <Knob key={sx} position={[sx * width * 0.24, drawer.y, face + 0.016]} />
          ))}
          {immersive ? (
            <Box
              size={[0.018, 0.032, 0.008]}
              position={[0, drawer.y, face + 0.02]}
              color={PALETTE.ebony}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}

      {detail === 'high' ? (
        <group position={[width * 0.24, top, 0]}>
          <Cylinder
            position={[0, 0.09, 0]}
            radiusTop={0.08}
            radiusBottom={0.055}
            height={0.18}
            segments={14}
            color={PALETTE.trim}
            finish="ceramic"
          />
          <Cylinder
            position={[0, 0.192, 0]}
            radiusTop={0.055}
            radiusBottom={0.062}
            height={0.028}
            segments={12}
            color={PALETTE.trim}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.145, 0]}
            radiusTop={0.083}
            radiusBottom={0.08}
            height={0.03}
            segments={14}
            color={accent}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.008, 0]}
            radiusTop={0.06}
            radiusBottom={0.058}
            height={0.016}
            segments={14}
            color={shade(PALETTE.trim, -0.14)}
            finish="ceramic"
            castShadow={false}
          />
          <Box
            size={[0.2, 0.028, 0.15]}
            position={[-width * 0.44, 0.014, 0]}
            rotation={[0, 0.2, 0]}
            color={PALETTE.leather}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/**
 * Hanging cupboard with an open shelf under it.
 *
 * A bedroom with no plumbing in it keeps its small business by the door: the
 * chamberstick you carry up, a tumbler of water, a towel. The door is stiles,
 * rails and a raised field like the wardrobe's, because the same hand made
 * both; the carcass is shallow so nobody walking that wall catches a shoulder
 * on it, and the shelf is carried on two struts rather than glued to plaster.
 *
 * Origin sits on the wall face at the underside of the carcass. The cornice
 * finishes 0.05 above `height`, which is what the caller hangs it by.
 */
export function HangingCupboard({
  width,
  height,
  accent,
  seed,
  detail,
  immersive,
}: {
  width: number;
  height: number;
  accent: string;
  seed: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const depth = 0.21;
  const doorWidth = width - 0.03;
  const inner = doorWidth - 0.16;
  const doorFace = depth + 0.028;
  const shelfY = -0.17;
  const shelfDepth = depth * 0.72;
  // Which way the door swings changes with the room, so two bedrooms under one
  // roof do not read as the same cupboard bought twice.
  const hinge = seededUnit(seed, 2) > 0.5 ? 1 : -1;
  // Burnt down by however many nights the room has been slept in.
  const candle = seededRange(seed, 6, 0.05, 0.115);

  return (
    <group>
      <Box
        size={[width, height, depth]}
        position={[0, height / 2, depth / 2]}
        color={shade(BED_TIMBER, -0.08)}
        finish="timber"
      />
      <Box
        size={[width + 0.07, 0.05, depth + 0.045]}
        position={[0, height + 0.025, (depth + 0.045) / 2]}
        color={shade(BED_TIMBER, 0.1)}
        finish="polishedTimber"
      />
      <Box
        size={[doorWidth, height - 0.04, 0.028]}
        position={[0, height / 2, depth + 0.014]}
        color={shade(BED_TIMBER, -0.14)}
        finish="timber"
      />

      {detail === 'high' ? (
        <>
          <Box
            size={[width + 0.03, 0.018, depth + 0.022]}
            position={[0, height - 0.008, (depth + 0.022) / 2]}
            color={shade(BED_TIMBER, 0.22)}
            finish="polishedTimber"
            castShadow={false}
          />
          {[-1, 1].map((sx) => (
            <Box
              key={`stile-${sx}`}
              size={[0.058, height - 0.04, 0.016]}
              position={[sx * (doorWidth / 2 - 0.033), height / 2, doorFace + 0.008]}
              color={shade(BED_TIMBER, 0.06)}
              finish="polishedTimber"
              castShadow={false}
            />
          ))}
          {[0.075, height - 0.075].map((y) => (
            <Box
              key={y}
              size={[inner, 0.055, 0.016]}
              position={[0, y, doorFace + 0.008]}
              color={shade(BED_TIMBER, 0.06)}
              finish="polishedTimber"
              castShadow={false}
            />
          ))}
          <Box
            size={[inner - 0.03, height - 0.21, 0.012]}
            position={[0, height / 2, doorFace + 0.002]}
            color={shade(BED_TIMBER, 0.16)}
            finish="polishedTimber"
            castShadow={false}
          />
        </>
      ) : null}

      <Knob
        position={[-hinge * (doorWidth / 2 - 0.033), height * 0.46, doorFace + 0.016]}
        radius={0.019}
      />
      {immersive ? (
        <Box
          size={[0.014, 0.026, 0.008]}
          position={[-hinge * (doorWidth / 2 - 0.033), height * 0.46 - 0.062, doorFace + 0.012]}
          color={PALETTE.ebony}
          finish="brass"
          castShadow={false}
        />
      ) : null}

      <Box
        size={[width + 0.06, 0.026, shelfDepth]}
        position={[0, shelfY, shelfDepth / 2]}
        color={shade(BED_TIMBER, 0.06)}
        finish="polishedTimber"
      />
      {detail === 'high'
        ? [-1, 1].map((sx) => (
            <Box
              key={`strut-${sx}`}
              size={[0.02, 0.14, 0.026]}
              position={[sx * (width / 2 - 0.015), shelfY - 0.058, shelfDepth * 0.36]}
              rotation={[0.66, 0, 0]}
              color={shade(BED_TIMBER, -0.16)}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}

      {/* Chamberstick: the pan you carry it by, the socket, and the stub. */}
      <group position={[-width * 0.27, shelfY + 0.013, shelfDepth * 0.52]}>
        <Cylinder
          position={[0, 0.007, 0]}
          radiusTop={0.05}
          radiusBottom={0.056}
          height={0.014}
          segments={12}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        {detail === 'high' ? (
          <Cylinder
            position={[0, 0.027, 0]}
            radiusTop={0.017}
            radiusBottom={0.023}
            height={0.026}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
        ) : null}
        <Cylinder
          position={[0, 0.04 + candle / 2, 0]}
          radiusTop={0.011}
          radiusBottom={0.013}
          height={candle}
          segments={8}
          color={shade(PALETTE.linen, 0.04)}
          finish="ceramic"
          castShadow={false}
        />
        {immersive ? (
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            position={[0.062, 0.012, 0]}
            radiusTop={0.007}
            height={0.036}
            segments={6}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        ) : null}
      </group>

      {immersive ? (
        <Cylinder
          position={[-width * 0.06, shelfY + 0.055, shelfDepth * 0.44]}
          radiusTop={0.031}
          radiusBottom={0.026}
          height={0.084}
          segments={12}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.42}
          depthWrite={false}
          castShadow={false}
        />
      ) : null}

      {/* Towel thrown over the front edge of the shelf, not folded onto it. */}
      {detail === 'high' ? (
        <group
          position={[width * 0.29, shelfY, shelfDepth]}
          rotation={[0, 0, seededRange(seed, 11, -0.06, 0.06)]}
        >
          <SoftBox
            size={[0.19, 0.05, 0.058]}
            radius={0.022}
            smoothness={2}
            position={[0, 0.005, -0.012]}
            color={shade(accent, 0.24)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.175, 0.2, 0.022]}
            position={[0.004, -0.118, 0.007]}
            color={shade(accent, 0.16)}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/**
 * What ends up on top of a wardrobe.
 *
 * Nobody leaves nearly a metre of clear timber at head height empty, and the
 * census said the room did: 1.96 m of polished cornice with nothing on it, in
 * the one part of the volume the kit had no other content for. Hat boxes and a
 * cased blanket are the honest answer — bulky, light, and needed twice a year,
 * which is exactly what goes up there.
 */
export function WardrobeTop({
  seed,
  width,
  detail,
}: {
  seed: string;
  width: number;
  detail: RoomDetail;
}) {
  const box = shade(PALETTE.oakPale, 0.16);
  const lid = shade(PALETTE.brick, 0.1);
  return (
    <group>
      <Cylinder
        position={[-width * 0.22, 0.085, 0]}
        radiusTop={0.155}
        radiusBottom={0.165}
        height={0.17}
        segments={14}
        color={box}
        finish="fabric"
      />
      <Cylinder
        position={[-width * 0.22, 0.182, 0]}
        radiusTop={0.164}
        radiusBottom={0.172}
        height={0.04}
        segments={14}
        color={lid}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[-width * 0.22 + 0.03, 0.244, 0.02]}
            radiusTop={0.115}
            radiusBottom={0.122}
            height={0.09}
            segments={12}
            color={shade(box, -0.12)}
            finish="fabric"
            castShadow={false}
          />
          <Cylinder
            position={[-width * 0.22 + 0.03, 0.3, 0.02]}
            radiusTop={0.126}
            height={0.026}
            segments={12}
            color={shade(lid, -0.16)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
      {/* A blanket rolled and strapped, set down at a careless angle — the cue
          that says somebody put it there rather than that it was modelled. */}
      <group position={[width * 0.24, 0.09, 0]} rotation={[0, seededRange(seed, 61, -0.3, 0.3), 0]}>
        <Cylinder
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.088}
          height={Math.min(0.54, width * 0.46)}
          segments={12}
          color={shade(PALETTE.wool, 0.12)}
          finish="fabric"
        />
        {detail === 'high' ? (
          <Box
            size={[0.03, 0.185, 0.185]}
            color={shade(PALETTE.leather, -0.12)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/**
 * The top of the chest, as somebody actually leaves it: a ewer standing in its
 * basin, a folded pile that has slid, and a candlestick pushed to the back.
 */
export function ChestTop({
  seed,
  width,
  accent,
  detail,
}: {
  seed: string;
  width: number;
  accent: string;
  detail: RoomDetail;
}) {
  const china = shade(PALETTE.trim, -0.02);
  return (
    <group>
      <Cylinder
        position={[-width * 0.26, 0.03, 0]}
        radiusTop={0.145}
        radiusBottom={0.108}
        height={0.06}
        segments={14}
        color={china}
        finish="ceramic"
      />
      <Cylinder
        position={[-width * 0.26, 0.058, 0]}
        radiusTop={0.128}
        height={0.01}
        segments={14}
        color={shade(accent, 0.22)}
        finish="ceramic"
        castShadow={false}
      />
      <group
        position={[-width * 0.26, 0.06, 0]}
        rotation={[0, seededRange(seed, 71, -0.5, 0.5), 0]}
      >
        <Cylinder
          position={[0, 0.075, 0]}
          radiusTop={0.062}
          radiusBottom={0.082}
          height={0.15}
          segments={12}
          color={china}
          finish="ceramic"
        />
        <Cylinder
          position={[0, 0.162, 0]}
          radiusTop={0.07}
          radiusBottom={0.06}
          height={0.03}
          segments={12}
          color={shade(china, -0.1)}
          finish="ceramic"
          castShadow={false}
        />
        {detail === 'high' ? (
          <Box
            size={[0.024, 0.09, 0.016]}
            position={[0.078, 0.1, 0]}
            rotation={[0, 0, -0.2]}
            color={china}
            finish="ceramic"
            castShadow={false}
          />
        ) : null}
      </group>

      {/* Linen folded and stacked, the top one askew. */}
      <group
        position={[width * 0.2, 0, 0.01]}
        rotation={[0, seededRange(seed, 73, -0.24, 0.24), 0]}
      >
        <SoftBox
          size={[0.28, 0.05, 0.2]}
          radius={0.012}
          position={[0, 0.025, 0]}
          color={shade(PALETTE.linen, 0.06)}
          finish="fabric"
          castShadow={false}
        />
        <SoftBox
          size={[0.26, 0.042, 0.19]}
          radius={0.012}
          position={[seededRange(seed, 75, -0.03, 0.03), 0.07, seededRange(seed, 77, -0.02, 0.02)]}
          rotation={[0, seededRange(seed, 79, -0.3, 0.3), 0]}
          color={shade(PALETTE.linen, -0.06)}
          finish="fabric"
          castShadow={false}
        />
      </group>

      {detail === 'high' ? (
        <group position={[width * 0.38, 0, -0.09]}>
          <Cylinder
            position={[0, 0.008, 0]}
            radiusTop={0.048}
            radiusBottom={0.054}
            height={0.016}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.05, 0]}
            radiusTop={0.012}
            radiusBottom={0.018}
            height={0.07}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.12, 0]}
            radiusTop={0.018}
            radiusBottom={0.02}
            height={0.075}
            segments={8}
            color={shade(PALETTE.linen, 0.04)}
            finish="ceramic"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}
