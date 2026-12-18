import type { ReactElement } from 'react';
import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';
import { BINDING, PAPER, Ledger } from './volumes';

/* ------------------------------------------------------------------ *
 * Storage and paperwork
 * ------------------------------------------------------------------ */

export function Pigeonholes({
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
  const height = 1.16;
  const base = 0.72;
  const depth = 0.28;
  /* One pigeonhole roughly every 0.3m: the cell size stays constant and the
     COUNT follows the carcass, so a wider unit is more holes, not fatter ones. */
  const columns = Math.max(3, Math.min(9, Math.round(width / 0.3)));
  const rows = 3;
  const cell = (width - 0.06) / columns;
  const rowHeight = (height - 0.06) / rows;
  return (
    <group>
      {/* Stand: a moulded top over turned legs. */}
      <Box
        size={[width, 0.05, depth]}
        position={[0, base, 0]}
        color={PALETTE.oak}
        finish="timber"
      />
      <Box
        size={[width + 0.02, 0.018, depth + 0.03]}
        position={[0, base - 0.033, 0.012]}
        color={shade(PALETTE.oak, -0.22)}
        finish="timber"
        castShadow={false}
      />
      {/* A stand this wide needs a middle pair of legs, or the top visibly sags. */}
      {(width > 1.5 ? ([-1, 0, 1] as const) : ([-1, 1] as const)).map((side) =>
        ([-1, 1] as const).map((row) => (
          <Cylinder
            key={`leg${side}${row}`}
            position={[side * (width / 2 - 0.09), (base - 0.028) / 2, row * (depth / 2 - 0.06)]}
            radiusTop={0.031}
            radiusBottom={0.022}
            height={base - 0.028}
            segments={8}
            color={PALETTE.oak}
            finish="polishedTimber"
          />
        )),
      )}
      <Box
        size={[width - 0.16, 0.03, depth - 0.08]}
        position={[0, 0.16, 0]}
        color={shade(PALETTE.oak, -0.1)}
        finish="timber"
        castShadow={false}
      />
      {/* Carcass. */}
      <Box
        size={[width, height, 0.02]}
        position={[0, base + 0.03 + height / 2, -depth / 2 + 0.01]}
        color={shade(PALETTE.oak, -0.24)}
        finish="timber"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={`end${side}`}
          size={[0.03, height, depth]}
          position={[side * (width / 2 - 0.015), base + 0.03 + height / 2, 0]}
          color={PALETTE.oak}
          finish="timber"
        />
      ))}
      {Array.from({ length: rows + 1 }, (_, index) => (
        <Box
          key={`row${index}`}
          size={[width, 0.022, depth]}
          position={[0, base + 0.03 + rowHeight * index, 0]}
          color={PALETTE.oak}
          finish="timber"
          castShadow={false}
        />
      ))}
      {Array.from({ length: rows }, (_, row) =>
        Array.from({ length: columns - 1 }, (_, column) => (
          <Box
            key={`div${row}-${column}`}
            size={[0.016, rowHeight - 0.03, depth - 0.02]}
            position={[
              -width / 2 + 0.03 + cell * (column + 1),
              base + 0.05 + rowHeight * row + rowHeight / 2,
              0.01,
            ]}
            color={shade(PALETTE.oak, 0.06)}
            finish="timber"
            castShadow={false}
          />
        )),
      )}
      {/* Cornice. */}
      <Box
        size={[width + 0.05, 0.05, depth + 0.04]}
        position={[0, base + 0.055 + height, 0.01]}
        color={PALETTE.oak}
        finish="polishedTimber"
        castShadow={false}
      />

      {detail === 'high'
        ? Array.from({ length: rows * columns }, (_, index) => {
            const row = Math.floor(index / columns);
            const column = index % columns;
            const x = -width / 2 + 0.03 + cell * (column + 0.5);
            const y = base + 0.05 + rowHeight * row;
            const kind = Math.floor(seededRange(seed, index * 6, 0, 3));
            if (kind === 0) {
              /* Rolled drawings, tied with tape. */
              return (
                <group key={index} position={[x, y, 0.01]}>
                  {[0, 1].map((roll) => (
                    <Cylinder
                      key={roll}
                      rotation={[Math.PI / 2, 0, 0]}
                      position={[roll * 0.055 - 0.028, 0.034 + roll * 0.03, 0]}
                      radiusTop={0.032}
                      height={depth - 0.07}
                      segments={10}
                      color={shade(PALETTE.linen, seededRange(seed, index + roll, -0.12, 0.02))}
                      finish="paintedTrim"
                      castShadow={false}
                    />
                  ))}
                  {immersive ? (
                    <Box
                      size={[0.008, 0.068, 0.068]}
                      position={[-0.028, 0.034, 0.03]}
                      color={PALETTE.brick}
                      finish="fabric"
                      castShadow={false}
                    />
                  ) : null}
                </group>
              );
            }
            if (kind === 1) {
              /* A few bound ledgers, leaning. */
              const count = 3;
              return (
                <group key={index} position={[x - cell * 0.2, y, 0.012]}>
                  {Array.from({ length: count }, (_, book) => {
                    const w = seededRange(seed, index * 6 + book, 0.03, 0.046);
                    const lean =
                      book === count - 1 ? -seededRange(seed, index + book, 0.05, 0.18) : 0;
                    const pivot = w / 2;
                    return (
                      <group
                        key={book}
                        position={[book * 0.05 + pivot, 0, 0]}
                        rotation={[0, 0, lean]}
                      >
                        <group position={[-pivot, 0, 0]}>
                          <Ledger
                            width={w}
                            height={rowHeight * seededRange(seed, index + book + 40, 0.56, 0.74)}
                            depth={depth - 0.09}
                            tone={shade(
                              seededPick(seed, index * 3 + book, BINDING),
                              seededRange(seed, index + book, -0.1, 0.1),
                            )}
                            page={seededPick(seed, index + book + 7, PAPER)}
                            immersive={immersive}
                          />
                        </group>
                      </group>
                    );
                  })}
                </group>
              );
            }
            /* A tied bundle of documents laid flat. */
            return (
              <group key={index} position={[x, y, 0.012]}>
                <Box
                  size={[cell - 0.07, 0.044, depth - 0.1]}
                  position={[0, 0.024, 0]}
                  color={shade(PALETTE.linen, -0.04)}
                  finish="paintedTrim"
                  castShadow={false}
                />
                <Box
                  size={[cell - 0.062, 0.008, depth - 0.09]}
                  position={[0, 0.05, 0]}
                  color={shade(PALETTE.oakPale, -0.1)}
                  finish="fabric"
                  castShadow={false}
                />
                {immersive ? (
                  <Box
                    size={[0.01, 0.052, depth - 0.086]}
                    position={[0, 0.028, 0]}
                    color={PALETTE.brick}
                    finish="fabric"
                    castShadow={false}
                  />
                ) : null}
              </group>
            );
          })
        : Array.from({ length: rows }, (_, row) => (
            <Box
              key={`bulk${row}`}
              size={[width - 0.12, rowHeight * seededRange(seed, row + 3, 0.42, 0.6), depth - 0.09]}
              position={[
                seededRange(seed, row + 11, -0.02, 0.02),
                base + 0.05 + rowHeight * row + rowHeight * seededRange(seed, row + 3, 0.21, 0.3),
                0.012,
              ]}
              color={shade(PALETTE.linen, seededRange(seed, row + 21, -0.16, 0))}
              finish="paintedTrim"
              castShadow={false}
            />
          ))}
      {immersive
        ? Array.from({ length: columns }, (_, column) => (
            <group
              key={`label${column}`}
              position={[
                -width / 2 + 0.03 + cell * (column + 0.5),
                base + 0.03 + rowHeight * 3 - 0.028,
                depth / 2 + 0.004,
              ]}
            >
              <Box
                size={[0.058, 0.024, 0.005]}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
              <Box
                size={[0.046, 0.015, 0.003]}
                position={[0, 0, 0.003]}
                color={PALETTE.linen}
                finish="paintedTrim"
                castShadow={false}
              />
            </group>
          ))
        : null}
    </group>
  );
}

/**
 * Filing cabinet: a steel carcass on a recessed plinth, three drawer fronts
 * standing proud with cup handles and brass card frames.
 */
export function FilingCabinet({ immersive }: { immersive: boolean }) {
  const width = 0.48;
  const depth = 0.62;
  const height = 1.08;
  const front = depth / 2;
  return (
    <group>
      <Box
        size={[width - 0.05, 0.07, depth - 0.05]}
        position={[0, 0.035, 0]}
        color={PALETTE.ebony}
        finish="iron"
      />
      <Box
        size={[width, height - 0.12, depth]}
        position={[0, 0.07 + (height - 0.12) / 2, 0]}
        color={PALETTE.steel}
        finish="iron"
      />
      <SoftBox
        size={[width + 0.026, 0.05, depth + 0.026]}
        radius={0.008}
        position={[0, height - 0.025, 0]}
        color={PALETTE.iron}
        finish="iron"
      />
      {[0, 1, 2].map((index) => {
        const tall = 0.285;
        const y = 0.225 + index * 0.3;
        return (
          <group key={index} position={[0, y, front]}>
            {/* Front proud of the carcass, with a shadow gap round it. */}
            <SoftBox
              size={[width - 0.03, tall, 0.024]}
              radius={0.006}
              position={[0, 0, 0.012]}
              color={shade(PALETTE.steel, 0.08)}
              finish="iron"
              castShadow={false}
            />
            <Box
              size={[width - 0.07, tall - 0.05, 0.008]}
              position={[0, -0.012, 0.026]}
              color={shade(PALETTE.steel, -0.04)}
              finish="iron"
              castShadow={false}
            />
            {/* Cup handle: a recessed pull between two cheeks. */}
            <Box
              size={[0.15, 0.03, 0.018]}
              position={[0, -tall / 2 + 0.055, 0.032]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {[-1, 1].map((side) => (
              <Box
                key={side}
                size={[0.014, 0.05, 0.026]}
                position={[side * 0.075, -tall / 2 + 0.052, 0.034]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            ))}
            {/* Card frame and its written label. */}
            <Box
              size={[0.15, 0.05, 0.008]}
              position={[0, tall / 2 - 0.06, 0.027]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[0.128, 0.034, 0.005]}
              position={[0, tall / 2 - 0.06, 0.031]}
              color={PALETTE.linen}
              finish="paintedTrim"
              castShadow={false}
            />
            {immersive ? (
              <>
                <Box
                  size={[0.09, 0.004, 0.002]}
                  position={[-0.006, tall / 2 - 0.058, 0.034]}
                  color={shade(PALETTE.wool, -0.24)}
                  finish="fabric"
                  castShadow={false}
                />
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[0.16, 0, 0.026]}
                  radiusTop={0.012}
                  height={0.008}
                  segments={8}
                  color={PALETTE.brass}
                  finish="brass"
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

/**
 * Deed boxes: the japanned tin chests a study's overflow actually lives in,
 * stacked on the floor. Each is a body with a proud lid rim, a beaded band, a
 * brass name plate and two drop handles on its ends.
 */
export function DeedBoxes({
  seed,
  count,
  immersive,
}: {
  seed: string;
  count: number;
  immersive: boolean;
}) {
  const nodes: ReactElement[] = [];
  let y = 0;
  for (let index = 0; index < count; index += 1) {
    const salt = 210 + index * 7;
    const width = seededRange(seed, salt, 0.44, 0.56);
    const depth = seededRange(seed, salt + 1, 0.3, 0.37);
    const tall = seededRange(seed, salt + 2, 0.16, 0.22);
    const body = seededPick(seed, salt + 3, [
      PALETTE.ebony,
      shade(PALETTE.iron, -0.1),
      shade(PALETTE.walnutDark, -0.1),
    ]);
    nodes.push(
      <group
        key={index}
        position={[
          seededRange(seed, salt + 4, -0.03, 0.03),
          y,
          seededRange(seed, salt + 5, -0.03, 0.03),
        ]}
        rotation={[0, seededRange(seed, salt + 6, -0.24, 0.24), 0]}
      >
        <Box
          size={[width, tall - 0.03, depth]}
          position={[0, (tall - 0.03) / 2, 0]}
          color={body}
          finish="iron"
        />
        {/* Lid, standing proud of the body all round. */}
        <Box
          size={[width + 0.012, 0.03, depth + 0.012]}
          position={[0, tall - 0.015, 0]}
          color={shade(body, 0.12)}
          finish="iron"
          castShadow={false}
        />
        <Box
          size={[width + 0.004, 0.008, depth + 0.004]}
          position={[0, tall - 0.036, 0]}
          color={shade(body, -0.24)}
          finish="iron"
          castShadow={false}
        />
        {/* Name plate. */}
        <Box
          size={[width * 0.42, tall * 0.3, 0.006]}
          position={[0, tall * 0.42, depth / 2 + 0.003]}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        {immersive ? (
          <>
            <Box
              size={[width * 0.32, tall * 0.14, 0.004]}
              position={[0, tall * 0.42, depth / 2 + 0.006]}
              color={PALETTE.linen}
              finish="paintedTrim"
              castShadow={false}
            />
            {[-1, 1].map((side) => (
              <Cylinder
                key={side}
                rotation={[0, 0, Math.PI / 2]}
                position={[side * (width / 2 + 0.008), tall * 0.5, 0]}
                radiusTop={0.008}
                height={0.016}
                segments={6}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
            ))}
          </>
        ) : null}
      </group>,
    );
    y += tall + 0.004;
  }
  return <group>{nodes}</group>;
}

/** Coopered wastepaper basket: staves inside two hoops, with the day's rejects. */
export function WasteBasket({ seed, immersive }: { seed: string; immersive: boolean }) {
  const staves = immersive ? 12 : 8;
  return (
    <group>
      <Cylinder
        position={[0, 0.16, 0]}
        radiusTop={0.145}
        radiusBottom={0.112}
        height={0.32}
        segments={14}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      {Array.from({ length: staves }, (_, index) => {
        const angle = (index / staves) * Math.PI * 2;
        return (
          <group key={index} rotation={[0, angle, 0]}>
            <Box
              size={[0.026, 0.31, 0.018]}
              position={[0, 0.163, 0.132]}
              rotation={[0.033, 0, 0]}
              color={shade(PALETTE.oak, seededRange(seed, index + 50, -0.16, 0.04))}
              finish="timber"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Two hoops and a rim — what actually holds a coopered basket together. */}
      <Cylinder
        position={[0, 0.28, 0]}
        radiusTop={0.15}
        radiusBottom={0.148}
        height={0.018}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.07, 0]}
        radiusTop={0.14}
        radiusBottom={0.136}
        height={0.016}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.322, 0]}
        radiusTop={0.152}
        radiusBottom={0.15}
        height={0.026}
        segments={16}
        color={PALETTE.oak}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Crumpled paper: overlapping lobes, not one smooth ball. */}
      {[0, 1, 2].map((index) => (
        <Sphere
          key={index}
          position={[
            seededRange(seed, index * 3 + 1, -0.05, 0.05),
            0.335 + seededRange(seed, index * 3 + 2, -0.01, 0.03),
            seededRange(seed, index * 3 + 3, -0.05, 0.05),
          ]}
          radius={seededRange(seed, index * 3 + 4, 0.036, 0.056)}
          segments={8}
          scale={[1, seededRange(seed, index * 3 + 5, 0.7, 0.95), 1.1]}
          color={shade(PALETTE.linen, seededRange(seed, index * 3 + 6, -0.1, 0.02))}
          finish="fabric"
          castShadow={false}
        />
      ))}
      <Sphere
        position={[0.25, 0.048, 0.15]}
        radius={0.052}
        segments={8}
        scale={[1, 0.8, 1.1]}
        color={shade(PALETTE.linen, seededRange(seed, 3, -0.06, 0.02))}
        finish="fabric"
      />
    </group>
  );
}

export const PRESS_TOP = 0.9;

export const PRESS_DEPTH = 0.46;

/**
 * Plan press: the shallow-drawered chest a drawing lives flat in. Bracket
 * plinth, a carcass of wide short drawers with brass card frames on their
 * fronts, and a moulded slab top at the height everything gets put down on.
 * One drawer stands open, with the sheet that stopped it closing caught over
 * the lip.
 */
export function PlanPress({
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
  const plinth = 0.075;
  const slab = 0.036;
  const carcass = PRESS_TOP - plinth - slab;
  /* Four drawers, because a press earns its name by keeping the paper flat:
     any deeper and a drawing would have to be rolled, and a roll goes in a
     pigeonhole instead. */
  const drawers = 4;
  const pitch = carcass / drawers;
  const front = PRESS_DEPTH / 2;
  /* One drawer left open — never the top one, which nobody leans over, and
     never the bottom, which you would have to kneel to leave standing. */
  const ajar = 1 + Math.floor(seededRange(seed, 118, 0, 2));
  const ajarY = plinth + pitch * (ajar + 0.5);
  return (
    <group>
      <Box
        size={[width - 0.05, plinth, PRESS_DEPTH - 0.04]}
        position={[0, plinth / 2, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <Box
        size={[width, carcass, PRESS_DEPTH]}
        position={[0, plinth + carcass / 2, 0]}
        color={PALETTE.oak}
        finish="timber"
      />
      <Box
        size={[width + 0.035, slab, PRESS_DEPTH + 0.035]}
        position={[0, PRESS_TOP - slab / 2, 0]}
        color={shade(PALETTE.oak, 0.08)}
        finish="polishedTimber"
      />
      {Array.from({ length: drawers }, (_, index) => (
        <group
          key={index}
          position={[0, plinth + pitch * (index + 0.5), front + (index === ajar ? 0.085 : 0)]}
        >
          <SoftBox
            size={[width - 0.045, pitch - 0.015, 0.024]}
            radius={0.005}
            position={[0, 0, 0.012]}
            color={shade(PALETTE.oak, seededRange(seed, 130 + index, -0.07, 0.05))}
            finish="polishedTimber"
            castShadow={false}
          />
          {detail === 'high' ? (
            <>
              {/* On a plan press the card frame is the pull: you hook a finger
                  under the brass and the whole drawer comes. */}
              <Box
                size={[0.134, 0.038, 0.012]}
                position={[0, -0.004, 0.027]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              {immersive ? (
                <Box
                  size={[0.108, 0.02, 0.004]}
                  position={[0, 0.001, 0.034]}
                  color={PALETTE.linen}
                  finish="paintedTrim"
                  castShadow={false}
                />
              ) : null}
            </>
          ) : null}
        </group>
      ))}

      {detail === 'high' ? (
        <>
          <Box
            size={[width * 0.42, 0.0016, 0.23]}
            position={[width * 0.05, ajarY + pitch * 0.36, front + 0.17]}
            rotation={[0.66, seededRange(seed, 119, -0.09, 0.09), 0]}
            color={PAPER[0]}
            finish="paintedTrim"
            castShadow={false}
          />
          {/* Somebody's tea, going cold on the one clear surface in the room. */}
          <Cylinder
            position={[width * 0.33, PRESS_TOP + 0.006, -0.03]}
            radiusTop={0.062}
            radiusBottom={0.05}
            height={0.012}
            segments={12}
            color={shade(PALETTE.linen, 0.05)}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[width * 0.33, PRESS_TOP + 0.043, -0.03]}
            radiusTop={0.043}
            radiusBottom={0.033}
            height={0.062}
            segments={12}
            color={PALETTE.trim}
            finish="ceramic"
          />
          {immersive ? (
            <>
              {/* Reading spectacles, folded, exactly where they were put down. */}
              {[-1, 1].map((side) => (
                <Cylinder
                  key={side}
                  position={[-width * 0.18 + side * 0.026, PRESS_TOP + 0.005, 0.09]}
                  radiusTop={0.023}
                  height={0.006}
                  segments={10}
                  color={PALETTE.glassCool}
                  finish="glass"
                  castShadow={false}
                />
              ))}
              <Box
                size={[0.018, 0.004, 0.007]}
                position={[-width * 0.18, PRESS_TOP + 0.007, 0.09]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            </>
          ) : null}
        </>
      ) : null}
    </group>
  );
}
