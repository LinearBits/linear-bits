import { createContext, useContext, useEffect, useRef } from 'react';
import { useFrame, useThree, type RootState } from '@react-three/fiber';

/**
 * Whether room anchors may move: off while the scene is hidden or the viewer
 * asks for reduced motion. Read through context so flipping it re-renders the
 * anchors alone, never the thousands of meshes around them.
 */
export const RoomMotionContext = createContext(true);

/**
 * An anchor's animation frame. The room canvas renders on demand, so a moving
 * anchor asks for its next frame itself; a room with nothing moving stays idle.
 */
export function useActiveFrame(
  active: boolean,
  callback: (state: RootState, delta: number) => void,
): void {
  const motion = useContext(RoomMotionContext);
  const invalidate = useThree((state) => state.invalidate);
  const running = motion && active;
  const prevMotionRef = useRef(motion);
  const resetPendingRef = useRef(false);

  useEffect(() => {
    if (running) {
      resetPendingRef.current = false;
      invalidate();
    } else if (prevMotionRef.current && !motion) {
      resetPendingRef.current = true;
      invalidate();
    }
    prevMotionRef.current = motion;
  }, [running, motion, invalidate]);

  useFrame((state, delta) => {
    if (!motion) {
      if (resetPendingRef.current) {
        resetPendingRef.current = false;
        callback(state, 0);
      }
      return;
    }
    resetPendingRef.current = false;
    callback(state, active ? delta : 0);
    if (active) state.invalidate();
  });
}
