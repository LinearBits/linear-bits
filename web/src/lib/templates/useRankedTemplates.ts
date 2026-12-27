import { useMemo, useState } from 'react';
import type { TemplateDefinition } from '@linearbits/shared/templates';
import type { TemplateLibraryView } from './useTemplateLibrary';

/**
 * A library with the most useful first: starred, used lately, the person's own,
 * then the rest. What was used lately is read once, so a row of buttons does not
 * move under the pointer when one of them is picked.
 */
export function useRankedTemplates<TPayload>(
  view: TemplateLibraryView<TPayload>,
): readonly TemplateDefinition<TPayload>[] {
  const [recent] = useState(view.recent);
  return useMemo(() => {
    const order = new Set([...view.stars, ...recent, ...view.saved.map((item) => item.id)]);
    const place = new Map([...order].map((id, index) => [id, index]));
    const of = (id: string) => place.get(id) ?? order.size;
    return view.templates.toSorted((a, b) => of(a.id) - of(b.id));
  }, [recent, view.saved, view.stars, view.templates]);
}
