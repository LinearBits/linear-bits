import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { SavedTemplate } from '@linearbits/shared/templates';
import { listTemplateLibraries, type TemplateApp, type TemplateLibrary } from './templateLibrary';

export interface PlacedSavedTemplate {
  readonly library: TemplateLibrary;
  readonly template: SavedTemplate;
}

export interface SavedTemplatesView {
  /** Null until they are found. */
  readonly saved: readonly PlacedSavedTemplate[] | null;
  readonly unsynced: boolean;
  /** Look again, after templates were added to a surface that had none. */
  readonly refresh: () => Promise<void>;
}

/** Everything the person saved, in every surface of one app or of all of them. */
export function useSavedTemplates(app?: TemplateApp): SavedTemplatesView {
  const [libraries, setLibraries] = useState<readonly TemplateLibrary[] | null>(null);
  const live = useRef(true);
  const refresh = useCallback(async () => {
    const found = await listTemplateLibraries(app);
    if (live.current) setLibraries(found);
  }, [app]);
  useEffect(() => {
    live.current = true;
    void refresh();
    return () => {
      live.current = false;
    };
  }, [refresh]);
  const subscribe = useCallback(
    (run: () => void) => {
      const stops = (libraries ?? []).map((library) => library.subscribe(run));
      return () => stops.forEach((stop) => stop());
    },
    [libraries],
  );
  // One string that changes with any of them, so the list below is read again.
  const version = useSyncExternalStore(subscribe, () =>
    (libraries ?? [])
      .map((library) => {
        const { items } = library.getState();
        return `${items.length}:${items[0]?.updatedAt ?? ''}:${library.isUnsynced()}`;
      })
      .join('|'),
  );
  return useMemo(
    () => ({
      saved:
        libraries?.flatMap((library) =>
          library.getState().items.map((template) => ({ library, template })),
        ) ?? null,
      unsynced: (libraries ?? []).some((library) => library.isUnsynced()),
      refresh,
    }),
    // `version` stands for what the libraries hold.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [libraries, refresh, version],
  );
}
