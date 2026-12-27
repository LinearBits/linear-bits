import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { SavedTemplate, TemplateDefinition } from '@linearbits/shared/templates';
import { fitsShape, payloadShape } from './payloadShape';
import { templateLibrary, type TemplateApp, type TemplateLibrary } from './templateLibrary';

export interface TemplateLibraryView<TPayload> {
  /** Yours first, then the built-in ones. */
  readonly templates: readonly TemplateDefinition<TPayload>[];
  readonly saved: readonly SavedTemplate<TPayload>[];
  readonly stars: ReadonlySet<string>;
  /** Ids used before, latest first. */
  readonly recent: readonly string[];
  readonly answers: Readonly<Record<string, string>>;
  readonly library: TemplateLibrary;
}

const NO_BUILT_INS: readonly never[] = [];

/**
 * A surface's templates: the built-in ones you pass and the person's own, with
 * their stars, recent use and remembered answers. Pass a stable `builtIn` list.
 * A saved one that does not have the parts the built-in ones have is left out here
 * and stays in Settings; pass `partial` when a saved one may keep only some parts.
 */
export function useTemplateLibrary<TPayload>(
  app: TemplateApp,
  surface: string,
  builtIn: readonly TemplateDefinition<TPayload>[] = NO_BUILT_INS,
  { partial = false }: { readonly partial?: boolean } = {},
): TemplateLibraryView<TPayload> {
  const library = templateLibrary(app, surface);
  const subscribe = useCallback((run: () => void) => library.subscribe(run), [library]);
  const state = useSyncExternalStore(subscribe, () => library.getState());
  const shape = useMemo(() => payloadShape(builtIn.map((item) => item.payload)), [builtIn]);
  return useMemo(() => {
    const saved = state.items.filter((item): item is SavedTemplate<TPayload> =>
      fitsShape(shape, item.payload, partial),
    );
    return {
      templates: [...saved, ...builtIn],
      saved,
      stars: new Set(
        Object.entries(state.stars)
          .filter(([, star]) => star.v)
          .map(([id]) => id),
      ),
      recent: Object.entries(state.used)
        .sort((a, b) => b[1].localeCompare(a[1]))
        .map(([id]) => id),
      answers: Object.fromEntries(
        Object.entries(state.answers).map(([key, answer]) => [key, answer.v]),
      ),
      library,
    };
  }, [builtIn, library, partial, shape, state]);
}
