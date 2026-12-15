import { useEffect } from 'react';
import { reportCrash } from '@/lib/telemetry/crashReporter';

/**
 * A non-standalone canvas must always be wired with a real plugin + item.
 * Falling back to the stub means a wiring bug that would otherwise render a
 * silent blank canvas — surface it in dev instead of failing quietly. (The
 * standalone interview canvas legitimately runs on the stub, so it's excluded.)
 */
export function useCanvasStageWiringReport(
  standalone: boolean,
  pluginProp: unknown,
  itemProp: unknown,
) {
  useEffect(() => {
    if (import.meta.env.DEV && !standalone && (!pluginProp || !itemProp)) {
      console.error(
        'CanvasStage: no plugin/item supplied outside standalone mode — falling back to an empty stub canvas. Check the ModeRouter wiring.',
      );
    }
    // The log above is DEV-only, so in production the same wiring bug only ever
    // showed up as the "could not load" alert — on the learner's screen, never
    // on ours.
    if (!standalone && (!pluginProp || !itemProp)) {
      reportCrash(new Error('CanvasStage: no plugin/item supplied outside standalone mode'), {
        where: 'canvas-stage-wiring',
        extra: { hasPlugin: Boolean(pluginProp), hasItem: Boolean(itemProp) },
      });
    }
  }, [standalone, pluginProp, itemProp]);
}
