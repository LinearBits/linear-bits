import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useCanvasFrame } from '@/surfaces/collaboration/canvas';

type VizTransportUi = {
  /** Transport overlay should be visible (pinned, playing, or forced). */
  open: boolean;
  /** Pin the overlay open (e.g. after header play). */
  pin: () => void;
  /** Release the pin when the pointer leaves the panel and playback is idle. */
  releaseIfIdle: () => void;
};

const VizTransportUiContext = createContext<VizTransportUi | null>(null);

export function VizTransportUiProvider({ children }: { children: ReactNode }) {
  const { player } = useCanvasFrame();
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    if (player.isPlaying) setPinned(true);
  }, [player.isPlaying]);

  const pin = useCallback(() => setPinned(true), []);
  const releaseIfIdle = useCallback(() => {
    if (!player.isPlaying) setPinned(false);
  }, [player.isPlaying]);

  const value = useMemo<VizTransportUi>(
    () => ({
      open: pinned || player.isPlaying,
      pin,
      releaseIfIdle,
    }),
    [pinned, player.isPlaying, pin, releaseIfIdle],
  );

  return <VizTransportUiContext.Provider value={value}>{children}</VizTransportUiContext.Provider>;
}

export function useVizTransportUi(): VizTransportUi | null {
  return useContext(VizTransportUiContext);
}
