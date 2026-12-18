import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';
import { POST } from './tableAndSeating';

export function Candelabra({ seed, immersive }: { seed: string; immersive: boolean }) {
  const arms = [-0.15, 0, 0.15];
  return (
    <group>
      {/* Stepped foot. */}
      <Cylinder
        position={[0, 0.008, 0]}
        radiusTop={0.086}
        radiusBottom={0.096}
        height={0.016}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.025, 0]}
        radiusTop={0.056}
        radiusBottom={0.07}
        height={0.018}
        segments={14}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Knop and stem. */}
      <Cylinder
        position={[0, 0.062, 0]}
        radiusTop={0.03}
        radiusBottom={0.05}
        height={0.056}
        segments={12}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.19, 0]}
        radiusTop={0.016}
        height={0.204}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.15, 0]}
        radiusTop={0.034}
        radiusBottom={0.03}
        height={0.022}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Arm bar. */}
      <Box
        size={[0.32, 0.016, 0.016]}
        position={[0, 0.284, 0]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {arms.map((x, index) => {
        const candle = seededRange(seed, 120 + index, 0.15, 0.24);
        return (
          <group key={x} position={[x, 0.292, 0]}>
            <Cylinder
              radiusTop={0.012}
              height={0.03}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {/* Drip pan — the wide dish is what makes it a candlestick. */}
            <Cylinder
              position={[0, 0.021, 0]}
              radiusTop={0.05}
              radiusBottom={0.026}
              height={0.014}
              segments={14}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0, 0.044, 0]}
              radiusTop={0.021}
              radiusBottom={0.024}
              height={0.034}
              segments={10}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0, 0.061 + candle / 2, 0]}
              radiusTop={0.0145}
              radiusBottom={0.017}
              height={candle}
              segments={10}
              color={PALETTE.trim}
              finish="ceramic"
            />
            {immersive ? (
              <>
                {/* Wax run down one side, then wick and flame. */}
                <Cylinder
                  position={[0.014, 0.075 + candle * 0.3, 0]}
                  radiusTop={0.004}
                  radiusBottom={0.006}
                  height={candle * 0.35}
                  segments={6}
                  color={shade(PALETTE.trim, -0.06)}
                  finish="ceramic"
                  castShadow={false}
                />
                <Cylinder
                  position={[0, 0.069 + candle, 0]}
                  radiusTop={0.0022}
                  radiusBottom={0.004}
                  height={0.016}
                  segments={6}
                  color={PALETTE.ebony}
                  finish="fabric"
                  castShadow={false}
                />
                <Sphere
                  position={[0, 0.089 + candle, 0]}
                  radius={0.016}
                  segments={8}
                  scale={[0.7, 1.6, 0.7]}
                  color={PALETTE.lampCore}
                  emissive={PALETTE.ember}
                  emissiveIntensity={2.2}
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

/** A plate with a flared rim and a dropped well — never a bare disc. */
export function TablePlate({
  radius,
  color,
  y,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: {
  radius: number;
  color: string;
  y: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <group position={[position[0], position[1] + y, position[2]]} rotation={rotation}>
      <Cylinder
        radiusTop={radius}
        radiusBottom={radius * 0.82}
        height={0.012}
        position={[0, 0.006, 0]}
        segments={18}
        color={color}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.0105, 0]}
        radiusTop={radius * 0.7}
        height={0.007}
        segments={16}
        color={shade(color, -0.07)}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}

export function PlaceSetting({
  seed,
  salt,
  immersive,
}: {
  seed: string;
  salt: number;
  immersive: boolean;
}) {
  return (
    <group rotation={[0, seededRange(seed, salt, -0.1, 0.1), 0]}>
      {/* Charger, then the dinner plate sitting inside its rim. */}
      <TablePlate radius={0.124} color={PALETTE.trim} y={0} />
      <TablePlate radius={0.096} color={PALETTE.linen} y={0.011} />
      {immersive ? (
        <SoftBox
          size={[0.085, 0.016, 0.115]}
          radius={0.006}
          position={[0, 0.028, 0.008]}
          rotation={[0, seededRange(seed, salt + 3, -0.4, 0.4), 0]}
          color={shade(PALETTE.linen, 0.05)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}

      {/* Wine glass: foot, stem, knop and bowl. */}
      <group position={[0.125, 0, -0.105]}>
        <Cylinder
          position={[0, 0.005, 0]}
          radiusTop={0.038}
          radiusBottom={0.04}
          height={0.01}
          segments={14}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.44}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.045, 0]}
          radiusTop={0.008}
          radiusBottom={0.011}
          height={0.072}
          segments={10}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.44}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.084, 0]}
          radiusTop={0.017}
          radiusBottom={0.012}
          height={0.014}
          segments={10}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.44}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.14, 0]}
          radiusTop={0.038}
          radiusBottom={0.022}
          height={0.1}
          segments={14}
          color={PALETTE.glassCool}
          finish="glass"
          castShadow={false}
          opacity={0.4}
          depthWrite={false}
        />
        {immersive ? (
          <Cylinder
            position={[0, 0.115, 0]}
            radiusTop={0.031}
            radiusBottom={0.023}
            height={0.046}
            segments={12}
            color={shade(PALETTE.leather, -0.1)}
            finish="glass"
            opacity={0.7}
            depthWrite={false}
            castShadow={false}
          />
        ) : null}
      </group>

      {/* Knife: blade, bolster, dark handle. Fork: handle, neck, head. */}
      <group position={[0.16, 0, 0]}>
        <Box
          size={[0.016, 0.004, 0.105]}
          position={[0, 0.002, 0.045]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        <Box
          size={[0.019, 0.009, 0.016]}
          position={[0, 0.0045, -0.012]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        <SoftBox
          size={[0.017, 0.011, 0.076]}
          radius={0.005}
          position={[0, 0.0055, -0.058]}
          color={PALETTE.ebony}
          finish="polishedTimber"
          castShadow={false}
        />
      </group>
      <group position={[-0.16, 0, 0.006]}>
        <SoftBox
          size={[0.017, 0.011, 0.078]}
          radius={0.005}
          position={[0, 0.0055, -0.056]}
          color={PALETTE.ebony}
          finish="polishedTimber"
          castShadow={false}
        />
        <Box
          size={[0.012, 0.004, 0.04]}
          position={[0, 0.002, 0.002]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        {immersive ? (
          [-1, 0, 1].map((tine) => (
            <Box
              key={tine}
              size={[0.005, 0.004, 0.045]}
              position={[tine * 0.008, 0.002, 0.043]}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
          ))
        ) : (
          <Box
            size={[0.024, 0.004, 0.045]}
            position={[0, 0.002, 0.043]}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
        )}
      </group>
    </group>
  );
}

export function Sideboard({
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
  const height = 0.9;
  const depth = 0.46;
  const footH = 0.13;
  const carcassTop = height - 0.063;
  /* Bays stay ~0.7m wide, so a sideboard sized to a longer wall gains a third
     drawer and door rather than growing two enormous ones. */
  const bays = Math.max(2, Math.min(4, Math.round(width / 0.72)));
  const bay = (width - 0.06 * (bays + 1)) / bays;
  const bayX = (index: number) => -width / 2 + 0.06 + bay / 2 + index * (bay + 0.06);
  const drawerH = 0.15;
  const drawerY = carcassTop - 0.015 - drawerH / 2;
  const doorTop = carcassTop - 0.015 - drawerH - 0.016;
  const doorBottom = footH + 0.02;
  const doorH = doorTop - doorBottom;
  const doorY = doorBottom + doorH / 2;
  const face = shade(PALETTE.walnut, 0.1);

  return (
    <group>
      {/* Bracket feet rather than a plinth block. */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <Cylinder
            key={`foot${sx}${sz}`}
            position={[sx * (width / 2 - 0.05), footH / 2, sz * (depth / 2 - 0.05)]}
            rotation={[0, Math.PI / 4, 0]}
            radiusTop={0.07 * POST}
            radiusBottom={0.046 * POST}
            height={footH}
            segments={4}
            color={PALETTE.walnutDark}
            finish="polishedTimber"
          />
        )),
      )}
      <Box
        size={[width, carcassTop - footH, depth]}
        position={[0, footH + (carcassTop - footH) / 2, 0]}
        color={shade(PALETTE.walnut, -0.14)}
        finish="timber"
      />
      <Box
        size={[width - 0.02, 0.03, depth]}
        position={[0, footH + 0.015, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
        castShadow={false}
      />

      {/* Moulded top, with a low gallery against the wall. */}
      <Box
        size={[width + 0.02, 0.018, depth + 0.02]}
        position={[0, carcassTop + 0.009, 0]}
        color={shade(PALETTE.oak, -0.26)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width + 0.05, 0.045, depth + 0.05]}
        position={[0, carcassTop + 0.04, 0]}
        color={PALETTE.oak}
        finish="polishedTimber"
      />
      <Box
        size={[width, 0.07, 0.022]}
        position={[0, carcassTop + 0.097, -depth / 2 - 0.014]}
        color={PALETTE.oak}
        finish="polishedTimber"
        castShadow={false}
      />

      {/* Drawers: front proud of the carcass, cock bead, two brass knobs. */}
      {Array.from({ length: bays }, (_, index) => (
        <group key={`drawer${index}`} position={[bayX(index), drawerY, depth / 2]}>
          <SoftBox
            size={[bay, drawerH, 0.022]}
            radius={0.005}
            position={[0, 0, 0.011]}
            color={face}
            finish="polishedTimber"
            castShadow={false}
          />
          <Box
            size={[bay - 0.04, drawerH - 0.032, 0.006]}
            position={[0, 0, 0.024]}
            color={shade(face, 0.06)}
            finish="polishedTimber"
            castShadow={false}
          />
          {[-1, 1].map((knob) => (
            <group key={knob} position={[knob * bay * 0.26, 0, 0.022]}>
              <Cylinder
                rotation={[Math.PI / 2, 0, 0]}
                position={[0, 0, 0.008]}
                radiusTop={0.007}
                height={0.016}
                segments={8}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              <Sphere
                position={[0, 0, 0.024]}
                radius={0.017}
                segments={10}
                scale={[1, 1, 0.7]}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
            </group>
          ))}
        </group>
      ))}

      {/* Doors: stiles and rails with the panel set back. */}
      {Array.from({ length: bays }, (_, index) => {
        // Doors hang in pairs meeting at the middle, so the knobs face inward.
        const side = index < bays / 2 ? -1 : 1;
        return (
          <group key={`door${index}`} position={[bayX(index), doorY, depth / 2]}>
            <Box
              size={[bay - 0.13, doorH - 0.13, 0.011]}
              position={[0, 0, 0.0055]}
              color={shade(PALETTE.walnut, -0.1)}
              finish="polishedTimber"
              castShadow={false}
            />
            {[-1, 1].map((s) => (
              <Box
                key={`stile${s}`}
                size={[0.065, doorH, 0.021]}
                position={[(s * (bay - 0.065)) / 2, 0, 0.0105]}
                color={face}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
            {[-1, 1].map((s) => (
              <Box
                key={`rail${s}`}
                size={[bay - 0.13, 0.065, 0.021]}
                position={[0, (s * (doorH - 0.065)) / 2, 0.0105]}
                color={shade(face, 0.04)}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
            <Sphere
              position={[side * -(bay / 2 - 0.045), 0.03, 0.031]}
              radius={0.019}
              segments={10}
              scale={[1, 1, 0.7]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {immersive ? (
              <>
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[side * -(bay / 2 - 0.045), 0.03, 0.026]}
                  radiusTop={0.014}
                  height={0.018}
                  segments={8}
                  color={PALETTE.brassDark}
                  finish="brass"
                  castShadow={false}
                />
                <Box
                  size={[0.016, 0.026, 0.006]}
                  position={[side * -(bay / 2 - 0.045), -0.03, 0.024]}
                  color={PALETTE.brassDark}
                  finish="brass"
                  castShadow={false}
                />
              </>
            ) : null}
          </group>
        );
      })}

      {/* Decanter: foot, shouldered body, neck and a cut stopper. */}
      <group position={[-width * 0.24, carcassTop + 0.062, 0]}>
        <Cylinder
          position={[0, 0.006, 0]}
          radiusTop={0.09}
          height={0.012}
          segments={14}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.09, 0]}
          radiusTop={0.062}
          radiusBottom={0.074}
          height={0.146}
          segments={14}
          color={PALETTE.glass}
          finish="glass"
          castShadow={false}
          opacity={0.45}
          depthWrite={false}
        />
        <Cylinder
          position={[0, 0.062, 0]}
          radiusTop={0.055}
          radiusBottom={0.068}
          height={0.086}
          segments={14}
          color={PALETTE.leather}
          finish="glass"
          opacity={0.74}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.175, 0]}
          radiusTop={0.026}
          radiusBottom={0.055}
          height={0.036}
          segments={12}
          color={PALETTE.glass}
          finish="glass"
          opacity={0.48}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.205, 0]}
          radiusTop={0.024}
          height={0.028}
          segments={12}
          color={PALETTE.glass}
          finish="glass"
          opacity={0.48}
          depthWrite={false}
          castShadow={false}
        />
        <Sphere
          position={[0, 0.238, 0]}
          radius={0.034}
          segments={10}
          scale={[1, 0.9, 1]}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.6}
          depthWrite={false}
          castShadow={false}
        />
      </group>

      {detail === 'high'
        ? [0, 1].map((index) => (
            <group
              key={index}
              position={[
                width * 0.04 + index * 0.095,
                carcassTop + 0.062,
                index === 0 ? -0.06 : 0.05,
              ]}
            >
              <Cylinder
                position={[0, 0.012, 0]}
                radiusTop={0.03}
                height={0.024}
                segments={12}
                color={shade(PALETTE.glassCool, -0.1)}
                finish="glass"
                opacity={0.55}
                depthWrite={false}
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.058, 0]}
                radiusTop={0.034}
                radiusBottom={0.029}
                height={0.07}
                segments={12}
                color={PALETTE.glassCool}
                finish="glass"
                opacity={0.4}
                depthWrite={false}
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.09, 0]}
                radiusTop={0.0345}
                radiusBottom={0.0335}
                height={0.007}
                segments={12}
                color={shade(PALETTE.glassCool, 0.16)}
                finish="glass"
                opacity={0.5}
                depthWrite={false}
                castShadow={false}
              />
            </group>
          ))
        : null}

      {detail === 'high' ? (
        <group position={[width * 0.3, carcassTop + 0.062, 0]}>
          <Cylinder
            position={[0, 0.008, 0]}
            radiusTop={0.075}
            height={0.016}
            segments={14}
            color={shade(PALETTE.stoneLight, -0.15)}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.062, 0]}
            radiusTop={0.1}
            radiusBottom={0.075}
            height={0.1}
            segments={14}
            color={seededPick(seed, 5, [PALETTE.stoneLight, PALETTE.plasterCool])}
            finish="ceramic"
          />
          <Cylinder
            position={[0, 0.108, 0]}
            radiusTop={0.103}
            radiusBottom={0.1}
            height={0.012}
            segments={14}
            color={shade(PALETTE.stoneLight, 0.1)}
            finish="ceramic"
            castShadow={false}
          />
          <Sphere
            position={[0, 0.185, 0]}
            radius={0.09}
            segments={10}
            scale={[1, 0.85, 1]}
            color={PALETTE.foliage}
            finish="fabric"
            castShadow={false}
          />
          <Sphere
            position={[0.07, 0.14, 0.05]}
            radius={0.058}
            segments={10}
            color={PALETTE.foliageDeep}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}
