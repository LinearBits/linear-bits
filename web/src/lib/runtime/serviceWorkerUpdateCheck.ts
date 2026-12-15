export function createVisibleUpdateCheck(
  update: () => Promise<unknown>,
  visibility: () => DocumentVisibilityState = () => document.visibilityState,
): () => Promise<unknown> | null {
  let inFlight: Promise<unknown> | null = null;
  return () => {
    if (visibility() !== 'visible') return null;
    if (inFlight) return inFlight;
    inFlight = update()
      .catch(() => undefined)
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
}
