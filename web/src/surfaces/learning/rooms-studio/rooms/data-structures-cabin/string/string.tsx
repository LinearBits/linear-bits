/**
 * String — the herbs along the eave.
 *
 * One twine of bunches in a fixed order, read left to right by a sliding window
 * and cut from the tail. A leaf is never swapped in place.
 */

import { useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, seededPick, seededRange, shade } from '@linearbits/rooms-3d/shared/materials';
import {
  Box,
  Cylinder,
  SoftBox,
  Sphere,
  Surface,
  type Vec3,
} from '@linearbits/rooms-3d/shared/primitives';
import { unitCone, unitTorus } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  CHARRED,
  HEMP,
  IRON,
  IRON_PALE,
  Ring,
  Strut,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
  alive,
  ease,
  lit,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

const EAVE_LINE_Y = 0.88;

const EAVE_LINE_X0 = -0.53;

const EAVE_LINE_X1 = 0.5;

/** Seven bunches at an irregular pitch: the order is the point, not the spacing. */
const HERB_U = [0.04, 0.165, 0.295, 0.385, 0.53, 0.675, 0.845];

const HERB_TONES = [PALETTE.foliage, PALETTE.foliageDeep, PALETTE.wool];

/** Where the line runs out, and the next bunch is only half tied on. */
const HERB_TAIL: Vec3 = [0.52, 0.63, 0.05];

function eavePoint(u: number): Vec3 {
  return [EAVE_LINE_X0 + (EAVE_LINE_X1 - EAVE_LINE_X0) * u, EAVE_LINE_Y - u * 0.035, 0];
}

/** One tied bunch of dried herbs, hanging head-up from the point it is tied at. */
function HerbBunch({
  length,
  width,
  tone,
  seed,
  salt,
  detail,
}: {
  length: number;
  width: number;
  tone: string;
  seed: string;
  salt: number;
  detail: 'low' | 'high';
}) {
  const high = detail === 'high';
  return (
    <group>
      {/* the stems, gathered where the twine bites */}
      {Array.from({ length: high ? 3 : 2 }, (_, index) => (
        <Strut
          key={`stem${index}`}
          from={[0, 0.012, 0]}
          to={[
            seededRange(seed, salt + index, -0.035, 0.035),
            -length * 0.3,
            seededRange(seed, salt + index + 7, -0.03, 0.03),
          ]}
          radius={0.005}
          segments={4}
          color={shade(TIMBER_PALE, -0.3)}
          finish="fabric"
        />
      ))}
      {/* the leaf: one taper, with a couple of smaller ones broken off it */}
      <Cylinder
        position={[0, -length * 0.62, 0]}
        radiusTop={width}
        radiusBottom={width * 0.16}
        height={length * 0.66}
        segments={high ? 10 : 6}
        color={tone}
        finish="fabric"
      />
      {high
        ? [-1, 1].map((side) => (
            <Cylinder
              key={side}
              position={[
                side * width * 0.62,
                -length * 0.56,
                seededRange(seed, salt + 11 + side, -0.02, 0.02),
              ]}
              rotation={[0, 0, side * seededRange(seed, salt + 13, 0.12, 0.26)]}
              radiusTop={width * 0.52}
              radiusBottom={width * 0.12}
              height={length * seededRange(seed, salt + 17 + side, 0.4, 0.56)}
              segments={7}
              color={shade(tone, seededRange(seed, salt + 19 + side, -0.14, 0.08))}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
      {high
        ? Array.from({ length: 3 }, (_, index) => (
            <Sphere
              key={`leaf${index}`}
              position={[
                seededRange(seed, salt + 23 + index, -width, width),
                -length * seededRange(seed, salt + 29 + index, 0.34, 0.78),
                seededRange(seed, salt + 31 + index, -width * 0.7, width * 0.7),
              ]}
              radius={width * 0.28}
              segments={8}
              scale={[1, 0.55, 0.7]}
              color={shade(tone, 0.12)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/** Bunches the window covers at once, and seconds for one full left-to-right scan. */
const WINDOW_SPAN = 2;

const WINDOW_CYCLE = 5;

/** Fraction of the cycle spent scanning; the rest slides the window home. */
const WINDOW_SCAN = 0.86;

/** Half-length of the window's cross bar before it is stretched to fit. */
const WINDOW_BAR = 0.5;

export function HerbLineAnchor({ color, active, detail }: AnchorProps) {
  const bunches = useRef<(THREE.Group | null)[]>([]);
  const leftClip = useRef<THREE.Group>(null);
  const rightClip = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Group>(null);
  const tying = useRef<THREE.Group>(null);
  const high = detail === 'high';
  const seed = 'string';

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    const u = active ? (time % WINDOW_CYCLE) / WINDOW_CYCLE : -1;
    const last = HERB_U.length - 1 - WINDOW_SPAN;

    // Where the window's two edges sit along the line, as u values.
    let lo = HERB_U[0]!;
    let hi = HERB_U[WINDOW_SPAN]!;
    if (u >= 0) {
      if (u < WINDOW_SCAN) {
        // The window advances one character at a time, and holds while it reads.
        const p = (u / WINDOW_SCAN) * last;
        const at = Math.min(last - 1, Math.floor(p));
        const k = ease((p - at - 0.08) / 0.66);
        lo = HERB_U[at]! + (HERB_U[at + 1]! - HERB_U[at]!) * k;
        hi =
          HERB_U[at + WINDOW_SPAN]! +
          (HERB_U[at + 1 + WINDOW_SPAN]! - HERB_U[at + WINDOW_SPAN]!) * k;
      } else {
        // Off the end, the window runs back to the start for the next pass.
        const k = ease((u - WINDOW_SCAN) / (1 - WINDOW_SCAN));
        lo = HERB_U[last]! + (HERB_U[0]! - HERB_U[last]!) * k;
        hi = HERB_U[HERB_U.length - 1]! + (HERB_U[WINDOW_SPAN]! - HERB_U[HERB_U.length - 1]!) * k;
      }
    }

    const leftPoint = eavePoint(lo);
    const rightPoint = eavePoint(hi);
    if (leftClip.current) leftClip.current.position.set(leftPoint[0], leftPoint[1], leftPoint[2]);
    if (rightClip.current)
      rightClip.current.position.set(rightPoint[0], rightPoint[1], rightPoint[2]);
    if (bar.current) {
      bar.current.position.set(
        (leftPoint[0] + rightPoint[0]) / 2,
        (leftPoint[1] + rightPoint[1]) / 2 + 0.055,
        leftPoint[2],
      );
      // One box stretched between the clips, so the frame is always exactly as
      // wide as the run of characters it holds.
      bar.current.scale.x = alive((rightPoint[0] - leftPoint[0]) / WINDOW_BAR);
    }

    bunches.current.forEach((group, index) => {
      if (!group) return;
      const at = HERB_U[index]!;
      // A soft edge, so a character reads as entering and leaving the window
      // rather than snapping into it.
      const inside =
        u < 0 ? 0 : Math.max(0, Math.min(1, (Math.min(at - lo, hi - at) + 0.02) / 0.05));
      const air = Math.sin(time * 1.15 + index * 0.85) * 0.055;
      group.position.y = inside * 0.045;
      group.rotation.z = air * (1 - inside * 0.6) + inside * 0.1;
      group.rotation.x = Math.sin(time * 0.83 + index * 1.35) * 0.032;
      group.scale.setScalar(alive(1 + inside * 0.08));
    });

    if (tying.current) {
      tying.current.rotation.z = 0.3 + (active ? Math.sin(time * 1.7 + 0.6) * 0.1 : 0);
    }
  });

  return (
    <group>
      {/* the eave: two posts, the plate they carry, and one rafter over it */}
      {[-0.57, 0.57].map((x) => (
        <group key={`post${x}`}>
          <SoftBox
            position={[x, 0.035, -0.06]}
            size={[0.22, 0.07, 0.34]}
            radius={0.02}
            color={TIMBER_DARK}
            finish="timber"
          />
          <Box
            position={[x, 0.53, -0.06]}
            size={[0.09, 0.99, 0.09]}
            color={TIMBER}
            finish="timber"
          />
        </group>
      ))}
      <Box
        position={[0, 1.06, -0.06]}
        size={[1.3, 0.1, 0.16]}
        color={TIMBER_DARK}
        finish="timber"
      />
      {high ? (
        <Box
          position={[0, 1.16, -0.1]}
          rotation={[0, 0, 0.15]}
          size={[1.16, 0.075, 0.13]}
          color={shade(TIMBER_DARK, 0.08)}
          finish="timber"
        />
      ) : null}
      {high
        ? [-0.3, 0.3].map((x) => (
            <Box
              key={`lath${x}`}
              position={[x, 1.11, -0.24]}
              size={[0.06, 0.03, 0.3]}
              color={shade(TIMBER, -0.1)}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}

      {/* the glazing the morning comes through */}
      <Box
        position={[0, 0.6, -0.32]}
        size={[1.04, 0.82, 0.02]}
        color={PALETTE.glass}
        finish="glass"
        opacity={0.3}
        depthWrite={false}
        transparent
        castShadow={false}
      />
      {high
        ? [-0.35, 0, 0.35].map((x) => (
            <Box
              key={`bar${x}`}
              position={[x, 0.6, -0.3]}
              size={[0.03, 0.84, 0.03]}
              color={PALETTE.trim}
              finish="paintedTrim"
              castShadow={false}
            />
          ))
        : null}
      {high ? (
        <Box
          position={[0, 0.72, -0.3]}
          size={[1.04, 0.028, 0.03]}
          color={PALETTE.trim}
          finish="paintedTrim"
          castShadow={false}
        />
      ) : null}
      <Box position={[0, 0.16, -0.29]} size={[1.12, 0.06, 0.2]} color={TIMBER} finish="timber" />

      {/* brass studs in the plate, one over each bunch: the positions are fixed
          even though the leaves on them are not */}
      {high
        ? HERB_U.map((u, index) => (
            <group key={`stud${u}`} position={[eavePoint(u)[0], 1.0, -0.06]}>
              <Cylinder
                radiusTop={0.011}
                radiusBottom={0.011}
                height={0.014}
                segments={8}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              {index % 2 === 0 ? (
                <Box
                  position={[0, 0.014, 0]}
                  size={[0.022, 0.008, 0.022]}
                  color={PALETTE.brass}
                  finish="brass"
                  castShadow={false}
                />
              ) : null}
            </group>
          ))
        : null}

      {/* the knife the sprigs were cut with, laid on the sill */}
      {high ? (
        <group position={[0.3, 0.21, -0.26]} rotation={[0, 0.3, 0]}>
          <Box size={[0.16, 0.012, 0.03]} color={IRON_PALE} finish="iron" castShadow={false} />
          <Box
            position={[-0.11, 0, 0]}
            size={[0.07, 0.024, 0.028]}
            color={PALETTE.leather}
            finish="fabric"
            castShadow={false}
          />
          <Cylinder
            position={[-0.145, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            radiusTop={0.011}
            radiusBottom={0.011}
            height={0.012}
            segments={6}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
        </group>
      ) : null}

      {/* one line, made fast at the near post and strung the length of the eave */}
      <Strut
        from={eavePoint(0)}
        to={eavePoint(1)}
        radius={0.009}
        segments={6}
        color={HEMP}
        finish="fabric"
        castShadow
      />
      {[0, 1].map((end) => (
        <Cylinder
          key={`nail${end}`}
          position={[
            end === 0 ? EAVE_LINE_X0 - 0.02 : EAVE_LINE_X1 + 0.02,
            eavePoint(end)[1],
            -0.01,
          ]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={0.009}
          radiusBottom={0.009}
          height={0.09}
          segments={6}
          color={IRON}
          finish="iron"
          castShadow={false}
        />
      ))}
      <Ring
        position={[EAVE_LINE_X0 - 0.01, eavePoint(0)[1], 0]}
        radius={0.022}
        tube={0.006}
        rotation={[0, Math.PI / 2, 0]}
        color={shade(HEMP, -0.16)}
      />

      {/* seven bunches, threaded on in order along that one line */}
      {HERB_U.map((u, index) => (
        <group key={u} position={eavePoint(u)}>
          {/* the twine takes a turn round the line before it drops */}
          <mesh
            rotation={[0, Math.PI / 2, 0]}
            scale={0.022}
            geometry={unitTorus(0.006 / 0.022, 5, 10)}
            castShadow={false}
          >
            <Surface color={shade(HEMP, -0.16)} finish="fabric" />
          </mesh>
          <group
            ref={(node) => {
              bunches.current[index] = node;
            }}
          >
            <HerbBunch
              length={seededRange(seed, index, 0.3, 0.52)}
              width={seededRange(seed, index + 20, 0.055, 0.085)}
              tone={shade(
                seededPick(seed, index + 40, HERB_TONES),
                seededRange(seed, index + 60, -0.16, 0.06),
              )}
              seed={seed}
              salt={index * 9 + 3}
              detail={detail}
            />
          </group>
          {/* the position of this character on the twine, burnt into a tag */}
          {high ? (
            <group position={[0, 0.045, 0.035]}>
              <Box
                size={[0.05, 0.032, 0.006]}
                color={TIMBER_PALE}
                finish="timber"
                castShadow={false}
              />
              {Array.from({ length: (index % 3) + 1 }, (_, stroke) => (
                <Box
                  key={stroke}
                  position={[(stroke - (index % 3) / 2) * 0.011, 0, 0.005]}
                  size={[0.004, 0.016, 0.004]}
                  color={CHARRED}
                  finish="timber"
                  castShadow={false}
                />
              ))}
            </group>
          ) : null}
        </group>
      ))}

      {/* the window: two clips on the line and one bar stretched between them */}
      <group ref={bar} position={[0, EAVE_LINE_Y + 0.055, 0]}>
        <Box
          size={[WINDOW_BAR, 0.022, 0.022]}
          color={color}
          finish="brass"
          {...lit(color, active, 0.3, 1.4)}
          castShadow={false}
        />
      </group>
      {[leftClip, rightClip].map((clip, side) => (
        <group
          key={side}
          ref={clip}
          position={eavePoint(side === 0 ? HERB_U[0]! : HERB_U[WINDOW_SPAN]!)}
        >
          <Box
            position={[0, 0.03, 0]}
            size={[0.024, 0.075, 0.024]}
            color={color}
            finish="brass"
            {...lit(color, active, 0.3, 1.4)}
            castShadow={false}
          />
          <Ring
            position={[0, 0, 0]}
            radius={0.03}
            tube={0.008}
            rotation={[0, Math.PI / 2, 0]}
            color={PALETTE.brassDark}
            {...lit(color, active, 0.2, 0.9)}
          />
          {high ? (
            <mesh
              position={[0, -0.05, 0]}
              rotation={[Math.PI, 0, 0]}
              scale={[0.022, 0.05, 0.022]}
              geometry={unitCone(6)}
              castShadow={false}
            >
              <Surface color={color} finish="brass" {...lit(color, active, 0.3, 1.5)} />
            </mesh>
          ) : null}
          {high ? (
            <Cylinder
              position={[0, 0.012, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              radiusTop={0.02}
              radiusBottom={0.02}
              height={0.03}
              segments={10}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}

      {/* the free end: the line runs on, and the next bunch is only half tied */}
      <Strut
        from={eavePoint(1)}
        to={[0.55, 0.78, 0.02]}
        radius={0.009}
        segments={5}
        color={HEMP}
        finish="fabric"
      />
      <Strut
        from={[0.55, 0.78, 0.02]}
        to={HERB_TAIL}
        radius={0.008}
        segments={5}
        color={HEMP}
        finish="fabric"
      />
      <group ref={tying} position={HERB_TAIL} rotation={[0, 0, 0.3]}>
        <mesh
          rotation={[0, Math.PI / 2, 0]}
          scale={0.026}
          geometry={unitTorus(0.007 / 0.026, 5, 12)}
          castShadow={false}
        >
          <Surface color={color} finish="fabric" {...lit(color, active, 0.35, 1.35)} />
        </mesh>
        <HerbBunch
          length={0.34}
          width={0.062}
          tone={shade(PALETTE.foliage, 0.06)}
          seed={seed}
          salt={77}
          detail={detail}
        />
        {/* the loose end of the twine, still being pulled through */}
        <Strut
          from={[0.02, 0, 0]}
          to={[0.11, -0.07, 0.03]}
          radius={0.006}
          segments={4}
          color={color}
          finish="fabric"
          {...lit(color, active, 0.3, 1.1)}
        />
      </group>

      {/* the ball it is all coming off, and the sprigs already cut from the line */}
      {high ? (
        <group position={[-0.3, 0.247, -0.26]}>
          <Sphere
            radius={0.062}
            segments={12}
            scale={[1, 0.92, 1]}
            color={shade(HEMP, -0.08)}
            finish="fabric"
          />
          {[0, 1, 2].map((wrap) => (
            <mesh
              key={wrap}
              rotation={[wrap * 0.7, wrap * 0.5, 0.3]}
              scale={0.062}
              geometry={unitTorus(0.005 / 0.062, 5, 14)}
              castShadow={false}
            >
              <Surface color={shade(HEMP, 0.1)} finish="fabric" />
            </mesh>
          ))}
        </group>
      ) : null}
      {high
        ? Array.from({ length: 3 }, (_, index) => (
            <Cylinder
              key={`cut${index}`}
              position={[
                0.06 + index * 0.13,
                0.235,
                -0.26 + seededRange(seed, 90 + index, -0.04, 0.04),
              ]}
              rotation={[0, seededRange(seed, 95 + index, -0.6, 0.6), Math.PI / 2]}
              radiusTop={0.045}
              radiusBottom={0.01}
              height={0.16}
              segments={7}
              color={shade(seededPick(seed, 99 + index, HERB_TONES), -0.1)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}
