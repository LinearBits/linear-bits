import { PALETTE, shade } from './materials';
import { Box, Cylinder, Ring, SoftBox, Sphere, type Vec3 } from './primitives';
import { Character, SKELETON, type CharacterDetail, type CharacterRig } from './character';

function SegmentedRing(props: {
  radius: number;
  tube: number;
  rotation?: Vec3;
  color: string;
  finish?: 'brass';
}) {
  return <Ring {...props} />;
}

export function Detective({
  position,
  scale = 1,
  mirror = false,
  watson = false,
  detail = 'high',
  rig,
}: {
  position?: Vec3;
  scale?: number;
  mirror?: boolean;
  watson?: boolean;
  detail?: CharacterDetail;
  rig?: CharacterRig;
}) {
  const coat = watson ? '#8d5146' : '#7c6c55';
  const fine = detail === 'high';
  // Children pass through the figure untouched, so anything hung off one side
  // has to be reflected here rather than by the rig.
  const mx = mirror ? -1 : 1;
  return (
    <Character
      grounded={PALETTE.walnutDark}
      position={position}
      scale={scale}
      mirror={mirror}
      detail={detail}
      rig={rig}
      skin="#d7a078"
      coat={coat}
      trousers={watson ? '#4a443e' : '#433a31'}
      shoes="#20191a"
      hair="#3c2a1f"
      eye={watson ? '#5a6f4e' : '#4e6472'}
      leftHand={rig ? undefined : watson ? [-0.22, 0.42, 0.04] : [-0.25, 0.48, 0.08]}
      rightHand={rig ? undefined : watson ? [0.2, 0.35, 0.02] : [0.27, 0.5, 0.08]}
      rightHold={
        !watson && fine ? (
          <group position={[0, -0.05, 0.02]} rotation={[0.5, 0, 0]}>
            <SegmentedRing
              radius={0.052}
              tube={0.008}
              rotation={[Math.PI / 2, 0, 0]}
              color="#c9a227"
              finish="brass"
            />
            <Cylinder
              position={[0, -0.075, 0]}
              radiusTop={0.011}
              height={0.1}
              segments={8}
              color="#4a3123"
              finish="polishedTimber"
            />
          </group>
        ) : null
      }
    >
      {watson ? (
        <>
          {/* Bowler: crown, brim, band. */}
          <Cylinder
            position={[0, SKELETON.crown + 0.03, 0]}
            radiusTop={0.118}
            radiusBottom={0.132}
            height={0.082}
            segments={16}
            color="#332923"
            finish="fabric"
          />
          <Cylinder
            position={[0, SKELETON.crown - 0.012, 0]}
            radiusTop={0.182}
            height={0.024}
            segments={16}
            color="#332923"
            finish="fabric"
          />
          <Cylinder
            position={[0, SKELETON.crown + 0.002, 0]}
            radiusTop={0.136}
            radiusBottom={0.136}
            height={0.022}
            segments={16}
            color="#1d1713"
            finish="fabric"
          />
          {fine ? (
            <SoftBox
              size={[0.062, 0.016, 0.02]}
              radius={0.007}
              position={[0, SKELETON.head - 0.048, 0.104]}
              color="#4a352a"
              finish="fabric"
            />
          ) : null}
          {/* Doctor's bag, hung off the free hand. */}
          <SoftBox
            size={[0.17, 0.14, 0.085]}
            radius={0.028}
            position={[mx * 0.235, 0.245, 0.055]}
            color="#5f3a25"
            finish="polishedTimber"
          />
          <Cylinder
            position={[mx * 0.235, 0.322, 0.055]}
            radiusTop={0.045}
            radiusBottom={0.045}
            height={0.008}
            segments={12}
            color="#3b2417"
            finish="polishedTimber"
          />
          <Box
            size={[0.172, 0.016, 0.088]}
            position={[mx * 0.235, 0.312, 0.055]}
            color="#b9922f"
            finish="brass"
          />
        </>
      ) : (
        <>
          {/* Deerstalker: dome, two peaks, ear flaps. */}
          <Sphere
            position={[0, SKELETON.crown + 0.008, 0]}
            radius={0.132}
            scale={[0.96, 0.62, 0.94]}
            segments={14}
            color="#6c6247"
            finish="fabric"
          />
          <SoftBox
            size={[0.2, 0.028, 0.078]}
            radius={0.012}
            position={[0, SKELETON.crown - 0.03, 0.086]}
            rotation={[0.18, 0, 0]}
            color="#6c6247"
            finish="fabric"
          />
          <SoftBox
            size={[0.2, 0.028, 0.078]}
            radius={0.012}
            position={[0, SKELETON.crown - 0.03, -0.086]}
            rotation={[-0.18, 0, 0]}
            color="#6c6247"
            finish="fabric"
          />
          {fine
            ? ([-1, 1] as const).map((side) => (
                <SoftBox
                  key={side}
                  size={[0.03, 0.072, 0.062]}
                  radius={0.016}
                  position={[side * 0.128, SKELETON.crown - 0.062, -0.004]}
                  color="#5d5440"
                  finish="fabric"
                />
              ))
            : null}
          {/* Cape collar over the shoulders. */}
          <Sphere
            position={[0, SKELETON.shoulder - 0.01, -0.012]}
            radius={0.168}
            scale={[1, 0.44, 0.92]}
            segments={14}
            color={shade(coat, -0.12)}
            finish="fabric"
          />
        </>
      )}
    </Character>
  );
}
