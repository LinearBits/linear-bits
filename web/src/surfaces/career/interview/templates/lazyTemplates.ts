import { Suspense, createElement, lazy, type ComponentType } from 'react';
import type { TemplatesMode } from './RowTemplates';

type Closed<P> = Omit<P, 'mode'> & { readonly mode: TemplatesMode | null };

/** A template gallery and its editor, fetched the first time one is opened. */
export function lazyTemplates<P extends { readonly mode: TemplatesMode }>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<Closed<P>> {
  const Dialog = lazy(() => load().then((component) => ({ default: component })));
  return function LazyTemplates(props: Closed<P>) {
    if (!props.mode) return null;
    return createElement(
      Suspense,
      { fallback: null },
      createElement(Dialog as ComponentType<P>, props as unknown as P),
    );
  };
}
