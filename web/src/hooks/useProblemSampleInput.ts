import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProblemPlugin } from '@/core/types';
import { readShareFromUrl, resolveShareItemId } from '@/store/navigation';

/**
 * Manages the sample input selection for the active problem.
 * Ensures sample ids do not carry over across problem switches,
 * restores any shared input from the URL upon problem load, and resets
 * custom user edits when selecting a new sample.
 */
export function useProblemSampleInput(
  plugin: ProblemPlugin<any, any> | undefined,
  activeItemId: string,
) {
  // The selected sample belongs to the problem it was picked on. Sample ids
  // (`g1`, `mix`…) repeat across plugins, so carrying one over to the next
  // problem while its plugin loads wrote `input=<old>` into the new problem's
  // URL — and the restore effect then read that back as a shared link.
  const [selection, setSelection] = useState(() => {
    // Capture the shared input from the URL at mount — the plugin loads async, so
    // waiting for it here would let the share-writer effect clobber the hash first.
    // The restore effect below validates/clamps it once the plugin resolves.
    const shared = readShareFromUrl();
    const sharedItemId = resolveShareItemId(shared);
    const initial =
      sharedItemId === activeItemId && shared?.input ? shared.input : (plugin?.inputs[0]?.id ?? '');
    return { itemId: activeItemId, inputId: initial };
  });

  const activeItemIdRef = useRef(activeItemId);
  activeItemIdRef.current = activeItemId;

  const setInputId = useCallback((id: string) => {
    setSelection({ itemId: activeItemIdRef.current, inputId: id });
  }, []);

  const inputId = selection.itemId === activeItemId ? selection.inputId : '';
  const [customInput, setCustomInput] = useState<unknown>(null);

  // Restore the sample input from the URL when the problem changes; default to first input.
  useEffect(() => {
    if (!plugin) return;
    const shared = readShareFromUrl();
    const sharedItemId = resolveShareItemId(shared);
    const fromUrl =
      sharedItemId === activeItemId &&
      shared?.input &&
      plugin.inputs.some((i) => i.id === shared.input)
        ? shared.input
        : null;
    setInputId(fromUrl ?? plugin.inputs[0]?.id ?? '');
    setCustomInput(null);
  }, [plugin, activeItemId, setInputId]);

  // Picking a different sample clears any custom edits.
  const selectInput = useCallback(
    (id: string) => {
      setInputId(id);
      setCustomInput(null);
    },
    [setInputId],
  );

  return { inputId, setInputId, customInput, setCustomInput, selectInput };
}
